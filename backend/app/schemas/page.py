from typing import Generic, TypeVar

from pydantic import BaseModel


Item = TypeVar("Item")


class RecordPage(BaseModel, Generic[Item]):
    records: list[Item]
    total: int
    page: int
    per_page: int
