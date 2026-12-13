import { useEffect, useState } from 'react';
import { Shield, UserCheck, UserX } from 'lucide-react';
import api from '@/lib/api';
import type { User } from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { Navigate } from 'react-router-dom';
import PageSkeleton from '@/components/ui/PageSkeleton';

export default function UsersPage() {
  const { isAdmin, user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  useEffect(() => { loadUsers(); }, []);

  async function loadUsers() {
    setError('');
    try {
      const res = await api.get<{ users: User[] }>('/users/');
      if (!Array.isArray(res.data?.users)) throw new Error('Users API returned an unexpected response shape');
      setUsers(res.data.users);
    } catch (err) { console.error(err); setUsers([]); setError('Could not load users.'); }
    finally { setLoading(false); }
  }

  async function toggleUser(userId: number, isActive: boolean) {
    setUpdatingId(userId);
    setError('');
    try {
      if (isActive) {
        await api.delete(`/users/${userId}`);
      } else {
        await api.put(`/users/${userId}`, { is_active: true });
      }
      await loadUsers();
    } catch (err) { console.error(err); setError('Could not update user access.'); }
    finally { setUpdatingId(null); }
  }

  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="page-shell">
      <div className="page-header">
        <h1 className="page-title">Users</h1>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      {loading ? (
        <PageSkeleton />
      ) : error ? null : (
        <div className="glass-card table-wrapper min-w-0">
          <table className="data-table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {users.length === 0 && <tr><td colSpan={6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No users found.</td></tr>}
              {users.map((u) => (
                <tr key={u.id}>
                  <td data-label="Name" className="font-medium text-white/85">{u.full_name}</td>
                  <td data-label="Email" style={{ color: 'var(--muted)' }}>{u.email}</td>
                  <td data-label="Role">
                    <span className={`badge ${u.role_name === 'admin' ? 'badge-warning' : 'badge-active'}`}>
                      {u.role_name === 'admin' && <Shield size={12} />}
                      {u.role_name}
                    </span>
                  </td>
                  <td data-label="Status">
                    <span className={`badge ${u.is_active ? 'badge-active' : 'badge-deceased'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td data-label="Joined" className="text-sm" style={{ color: 'var(--muted)' }}>{new Date(u.created_at).toLocaleDateString()}</td>
                  <td data-label="Actions">
                    <button
                      onClick={() => toggleUser(u.id, u.is_active)}
                      disabled={updatingId === u.id || (u.is_active && currentUser?.id === u.id)}
                      title={currentUser?.id === u.id ? 'You cannot deactivate your own account' : undefined}
                      className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-primary'}`}
                      id={`toggle-user-${u.id}`}
                    >
                      {u.is_active ? <><UserX size={14} /> Deactivate</> : <><UserCheck size={14} /> Activate</>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
