/**
 * EditProfileModal.jsx
 * Modal para editar los datos del perfil del usuario logueado
 * (full_name, career, semester, shift, phone, bio y avatar en el bucket `avatars`).
 */
import { useState, useRef } from 'react';
import { X, Camera, Save, Phone, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { carreras, semestres, turnos } from '../lib/constants';
import { uploadAvatar, validateImageFile } from '../services/storageService';

export default function EditProfileModal({ isOpen, onClose, onProfileUpdated }) {
  const { user, updateUserProfile } = useAuth();
  const fileInputRef = useRef(null);

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [career, setCareer] = useState(user?.career || '');
  const [semester, setSemester] = useState(user?.semester || 1);
  const [shift, setShift] = useState(user?.shift || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !user) return null;

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    try {
      validateImageFile(file);
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    } catch (err) {
      setError(err.message);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('El nombre completo es obligatorio');
      return;
    }

    setLoading(true);
    setError('');

    try {
      let avatarUrl = user.avatar_url;
      if (avatarFile) {
        avatarUrl = await uploadAvatar(avatarFile, user.id);
      }

      const updated = await updateUserProfile({
        full_name: fullName.trim(),
        career,
        semester: parseInt(semester, 10),
        shift: shift || null,
        phone: phone.trim() || null,
        bio: bio.trim(),
        avatar_url: avatarUrl,
      });

      if (onProfileUpdated) onProfileUpdated(updated);
      onClose();
    } catch (err) {
      setError(err.message || 'Error al actualizar el perfil');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl dark:border dark:border-zinc-800 dark:bg-zinc-900 sm:max-w-lg sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">Editar Perfil</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <img
                src={avatarPreview}
                alt={fullName}
                className="h-20 w-20 rounded-full border-2 border-slate-200 bg-slate-100 object-cover dark:border-zinc-700 dark:bg-zinc-800"
              />
              <label
                className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-blue-900 text-white shadow-md transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                title="Cambiar foto de perfil"
              >
                <Camera size={14} />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
            </div>
            <span className="text-xs text-slate-400 dark:text-zinc-500">Toca la cámara para cambiar foto (máx. 5 MB)</span>
          </div>

          {/* Nombre completo */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Nombre completo
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:ring-blue-950"
            />
          </div>

          {/* Carrera */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Carrera
            </label>
            <select
              value={career}
              onChange={(e) => setCareer(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:ring-blue-950"
            >
              {carreras.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Semestre y Turno en 2 columnas */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
                Semestre
              </label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:ring-blue-950"
              >
                {semestres.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-zinc-300">
                <Clock size={12} className="text-slate-400 dark:text-zinc-500" />
                Turno
              </label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-blue-500 dark:focus:ring-blue-950"
              >
                <option value="">Sin especificar</option>
                {turnos.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Teléfono / WhatsApp */}
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-zinc-300">
              <Phone size={12} className="text-slate-400 dark:text-zinc-500" />
              Teléfono / WhatsApp (opcional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+58 412 1234567 o 04121234567"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
            />
            <p className="mt-1 text-[11px] text-slate-400 dark:text-zinc-500">
              Visible en tu perfil y en tus publicaciones de Mercado para contactarte por WhatsApp.
            </p>
          </div>

          {/* Bio */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-zinc-300">
              Biografía
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              maxLength={200}
              placeholder="Cuéntale a la comunidad sobre ti, tus intereses o materias..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-blue-500 dark:focus:ring-blue-950"
            />
            <p className="mt-1 text-right text-[11px] text-slate-400 dark:text-zinc-500">{bio.length}/200</p>
          </div>

          {error && <p className="text-sm text-red-500 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Save size={16} />
            {loading ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      </div>
    </div>
  );
}
