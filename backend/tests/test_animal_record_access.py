import unittest
import tempfile
from pathlib import Path
from unittest.mock import patch
from datetime import date, datetime, timezone

from fastapi import HTTPException
from PIL import Image, ImageChops
import qrcode
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import *  # noqa: F401,F403 - register model relationships
from app.models.animal import Animal
from app.models.health_record import HealthRecord
from app.models.treatment import Treatment
from app.models.vaccination import Vaccination
from app.models.movement import Movement
from app.models.qr_code import QRCode
from app.models.role import Role
from app.models.user import User
from app.routers import health_records, treatments, vaccinations, movements, animals, qr_codes
from app.schemas.animal import AnimalCreate, AnimalBatchCreate
from app.schemas.health_record import HealthRecordCreate, HealthRecordUpdate
from app.schemas.treatment import TreatmentCreate
from app.schemas.vaccination import VaccinationCreate
from app.schemas.movement import MovementCreate, MovementUpdate
from app.services import qr_service


class AnimalRecordAccessTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        role = Role(name="user")
        self.db.add(role)
        self.db.flush()
        self.owner = User(email="owner@example.com", full_name="Owner", hashed_password="unused", role_id=role.id)
        self.other = User(email="other@example.com", full_name="Other", hashed_password="unused", role_id=role.id)
        self.db.add_all([self.owner, self.other])
        self.db.flush()
        self.animal = Animal(animal_uid="TEST-1", species="cattle", gender="female", owner_id=self.owner.id, registered_by=self.owner.id)
        self.db.add(self.animal)
        self.db.flush()
        self.record = HealthRecord(animal_id=self.animal.id, record_type="checkup", description="Healthy", record_date=date.today(), recorded_by=self.owner.id)
        self.db.add(self.record)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def assert_forbidden(self, action):
        with self.assertRaises(HTTPException) as error:
            action()
        self.assertEqual(error.exception.status_code, 403)

    def test_other_user_cannot_read_animal_records_or_timeline(self):
        for action in (
            lambda: health_records.get_animal_health_records(self.animal.id, self.db, self.other),
            lambda: treatments.get_animal_treatments(self.animal.id, self.db, self.other),
            lambda: vaccinations.get_animal_vaccinations(self.animal.id, self.db, self.other),
            lambda: movements.get_animal_movements(self.animal.id, self.db, self.other),
            lambda: movements.get_animal_timeline(self.animal.id, self.db, self.other),
        ):
            self.assert_forbidden(action)

    def test_other_user_cannot_create_or_update_records(self):
        today = date.today()
        for action in (
            lambda: health_records.create_health_record(HealthRecordCreate(animal_id=self.animal.id, record_type="checkup", description="Test", record_date=today), self.db, self.other),
            lambda: treatments.create_treatment(TreatmentCreate(animal_id=self.animal.id, treatment_type="medication", treatment_date=today), self.db, self.other),
            lambda: vaccinations.create_vaccination(VaccinationCreate(animal_id=self.animal.id, vaccine_name="Test", vaccination_date=today), self.db, self.other),
            lambda: movements.create_movement(MovementCreate(animal_id=self.animal.id, movement_type="transfer", from_location="A", to_location="B", departure_date=datetime.now(timezone.utc)), self.db, self.other),
            lambda: health_records.update_health_record(self.record.id, HealthRecordUpdate(description="Changed"), self.db, self.other),
        ):
            self.assert_forbidden(action)
        self.db.refresh(self.record)
        self.assertEqual(self.record.description, "Healthy")

    def test_treatment_cannot_reference_another_animals_health_record(self):
        second = Animal(animal_uid="TEST-2", species="goat", gender="male", owner_id=self.owner.id, registered_by=self.owner.id)
        self.db.add(second)
        self.db.commit()
        data = TreatmentCreate(animal_id=second.id, health_record_id=self.record.id, treatment_type="medication", treatment_date=date.today())
        with self.assertRaises(HTTPException) as error:
            treatments.create_treatment(data, self.db, self.owner)
        self.assertEqual(error.exception.status_code, 400)

    def test_health_record_description_cannot_be_cleared(self):
        with self.assertRaises(HTTPException) as error:
            health_records.update_health_record(self.record.id, HealthRecordUpdate(description=None), self.db, self.owner)
        self.assertEqual(error.exception.status_code, 422)

    def test_deleting_health_record_cannot_modify_another_creators_treatment(self):
        treatment = Treatment(animal_id=self.animal.id, health_record_id=self.record.id,
                              treatment_type="therapy", treatment_date=date.today(), recorded_by=self.other.id)
        self.db.add(treatment)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            health_records.delete_health_record(self.record.id, self.db, self.owner)
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(treatment.health_record_id, self.record.id)
        self.other.role = Role(name="admin")
        self.db.commit()
        health_records.delete_health_record(self.record.id, self.db, self.other)
        self.db.refresh(treatment)
        self.assertIsNone(treatment.health_record_id)

    def test_correcting_and_deleting_movements_restores_status(self):
        def log(kind):
            data = MovementCreate(animal_id=self.animal.id, movement_type=kind, from_location="A",
                                  to_location="B", departure_date=datetime.now(timezone.utc))
            return movements.create_movement(data, self.db, self.owner)

        sale = log("sale")
        transfer = log("transfer")
        movements.update_movement(transfer.id, MovementUpdate(movement_type="slaughter"), self.db, self.owner)
        self.assertEqual(self.animal.status, "deceased")
        movements.delete_movement(transfer.id, self.db, self.owner)
        self.assertEqual(self.animal.status, "sold")
        movements.delete_movement(sale.id, self.db, self.owner)
        self.assertEqual(self.animal.status, "active")

    def test_animal_notes_are_returned_to_owner(self):
        self.animal.notes = "Keep separate during treatment"
        self.db.commit()
        detail = animals.get_animal(self.animal.id, self.db, self.owner)
        self.assertEqual(detail.notes, "Keep separate during treatment")

    def test_failed_batch_rolls_back_earlier_animal_and_qr_file(self):
        with tempfile.TemporaryDirectory() as directory:
            qr_path = Path(directory) / "new-qr.png"

            def make_qr(_uid):
                qr_path.write_bytes(b"test image")
                return "https://example.com/trace/test", str(qr_path)

            batch = AnimalBatchCreate(animals=[
                AnimalCreate(species="cattle", gender="female"),
                AnimalCreate(species="goat", gender="male", owner_id=self.other.id),
            ])
            with patch("app.services.animal_service.generate_qr_code", side_effect=make_qr):
                self.assert_forbidden(lambda: animals.batch_register(batch, self.db, self.owner))
            self.assertFalse(qr_path.exists())
            self.assertEqual(self.db.query(Animal).count(), 1)

    def test_successful_batch_commits_all_animals(self):
        with tempfile.TemporaryDirectory() as directory:
            def make_qr(uid):
                qr_path = Path(directory) / f"{uid}.png"
                qr_path.write_bytes(b"test image")
                return f"https://example.com/trace/{uid}", str(qr_path)

            batch = AnimalBatchCreate(animals=[
                AnimalCreate(species="cattle", gender="female"),
                AnimalCreate(species="goat", gender="male"),
            ])
            with patch("app.services.animal_service.generate_qr_code", side_effect=make_qr):
                result = animals.batch_register(batch, self.db, self.owner)
            self.assertEqual(len(result), 2)
            self.assertEqual(self.db.query(Animal).count(), 3)
            self.assertEqual({item.owner_id for item in result}, {self.owner.id})
            for item, species_code in zip(result, ("CATTL", "GOAT")):
                prefix, species, year, serial = item.animal_uid.split("-")
                self.assertEqual((prefix, species, year), ("LV", species_code, str(datetime.now(timezone.utc).year)))
                self.assertRegex(serial, r"^[A-Z0-9]{6}$")
                self.assertRegex(serial, r"[A-Z]")
                self.assertRegex(serial, r"[0-9]")

    def test_serial_retry_and_qr_trace_preserve_existing_identifiers(self):
        year = datetime.now(timezone.utc).year
        self.animal.animal_uid = f"LV-CATTL-{year}-A1B2C3"
        self.db.commit()
        # Skip unmixed candidates, then retry a serial already assigned to another animal.
        with tempfile.TemporaryDirectory() as directory, patch(
            "app.services.qr_service.QR_CODE_DIR", directory
        ), patch("app.services.animal_service.secrets.choice",
                 side_effect="ABCDEF123456A1B2C3Z9Y8X7"):
            created = animals.register_animal(
                AnimalCreate(species="cattle", gender="female"), self.db, self.owner
            )
            self.assertEqual(created.animal_uid, f"LV-CATTL-{year}-Z9Y8X7")
            qr = self.db.query(QRCode).filter_by(animal_id=created.id).one()
            self.assertTrue(qr.qr_data.endswith("/" + created.animal_uid))
            self.assertTrue(Path(qr.qr_image_path).is_file())
            trace = qr_codes.public_trace_animal(created.animal_uid, self.db)
            self.assertEqual(trace["animal"]["animal_uid"], created.animal_uid)

    def test_existing_qr_gets_printed_uid_below_unchanged_scan_area(self):
        uid = "LV-CATTL-2026-A7B3X9"
        self.animal.animal_uid = uid
        url = qr_service.build_qr_data(uid)
        original = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H)
        original.add_data(url)
        code = original.make_image(fill_color="#1a1a2e", back_color="white").get_image()
        with tempfile.TemporaryDirectory() as directory, patch.object(qr_service, "QR_CODE_DIR", directory):
            old_path = Path(directory) / f"qr_{uid}.png"
            code.save(old_path)
            self.db.add(QRCode(animal_id=self.animal.id, qr_data=url, qr_image_path=str(old_path)))
            self.db.commit()
            response = qr_codes.get_qr_code(self.animal.id, self.db, self.owner)
            with Image.open(response.path) as label:
                self.assertEqual(label.width, code.width)
                self.assertGreater(label.height, code.height)
                scan_area = label.crop((0, 0, code.width, code.height))
                self.assertIsNone(ImageChops.difference(scan_area, code).getbbox())
                caption = label.crop((0, code.height, label.width, label.height))
                ink = ImageChops.invert(caption).getbbox()
                self.assertIsNotNone(ink)
                self.assertGreater(ink[0], 0)
                self.assertLess(ink[2], label.width)
                self.assertLess(ink[3], caption.height)
            with patch("app.routers.qr_codes.generate_qr_code") as generate:
                cached = qr_codes.get_qr_code(self.animal.id, self.db, self.owner)
                self.assertEqual(cached.path, response.path)
                generate.assert_not_called()

    def test_legacy_qr_serials_still_resolve(self):
        for serial in ("0001S", "123456ABCDEF"):
            uid = f"LV-CATTL-2026-{serial}"
            self.animal.animal_uid = uid
            self.db.commit()
            trace = qr_codes.public_trace_animal(uid, self.db)
            self.assertEqual(trace["animal"]["animal_uid"], uid)

    def test_aggregate_lists_include_only_visible_animals(self):
        self.db.add_all([
            Treatment(animal_id=self.animal.id, treatment_type="medication", treatment_date=date.today(), recorded_by=self.owner.id),
            Vaccination(animal_id=self.animal.id, vaccine_name="Test vaccine", vaccination_date=date.today(), recorded_by=self.owner.id),
            Movement(animal_id=self.animal.id, movement_type="transfer", from_location="A", to_location="B", departure_date=datetime.now(timezone.utc), recorded_by=self.owner.id),
        ])
        self.db.commit()
        for list_records in (
            health_records.list_health_records,
            treatments.list_treatments,
            vaccinations.list_vaccinations,
            movements.list_movements,
        ):
            visible = list_records(1, 50, self.db, self.owner)
            hidden = list_records(1, 50, self.db, self.other)
            self.assertEqual(visible.total, 1)
            self.assertEqual(len(visible.records), 1)
            self.assertEqual(hidden.total, 0)
            self.assertEqual(hidden.records, [])

        second_page = health_records.list_health_records(2, 1, self.db, self.owner)
        self.assertEqual(second_page.total, 1)
        self.assertEqual(second_page.records, [])

    def test_qr_regeneration_reuses_unique_row_and_persists_new_data(self):
        with tempfile.TemporaryDirectory() as directory:
            qr_path = Path(directory) / "qr.png"
            qr_path.write_bytes(b"test image")
            with patch("app.routers.qr_codes.generate_qr_code", return_value=("old-link", str(qr_path))):
                qr_codes.regenerate_qr_code(self.animal.id, self.db, self.owner)
            with patch("app.routers.qr_codes.generate_qr_code", return_value=("new-link", str(qr_path))):
                qr_codes.regenerate_qr_code(self.animal.id, self.db, self.owner)
            self.assertEqual(self.db.query(QRCode).filter(QRCode.animal_id == self.animal.id).count(), 1)

            with patch("app.routers.qr_codes.resolve_qr_code_path", return_value=str(qr_path)), \
                 patch("app.routers.qr_codes.build_qr_data", return_value="latest-link"), \
                 patch("app.routers.qr_codes.generate_qr_code", return_value=("latest-link", str(qr_path))):
                qr_codes.get_qr_code(self.animal.id, self.db, self.owner)
            stored = self.db.query(QRCode).filter(QRCode.animal_id == self.animal.id).one()
            self.assertEqual(stored.qr_data, "latest-link")


if __name__ == "__main__":
    unittest.main()
