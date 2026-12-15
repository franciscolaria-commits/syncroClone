import { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { api } from '../services/api.js';
import { useModal } from './ModalProvider.jsx';

export default function CoachSecurityPanel() {
  const modal = useModal();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword) {
      await modal.alert('Debes ingresar tu contraseña actual.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      await modal.alert('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      await modal.alert('La confirmación de la nueva contraseña no coincide.');
      return;
    }
    if (newPassword === currentPassword) {
      await modal.alert('La nueva contraseña debe ser diferente a la contraseña actual.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.put('/api/v1/coaches/profile/password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      await modal.alert('¡Contraseña actualizada con éxito! Recuerda utilizarla la próxima vez que inicies sesión.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPass(false);
      setShowNewPass(false);
      setShowConfirmPass(false);
    } catch (err) {
      await modal.alert('Error al cambiar contraseña: ' + (err.message || 'Error del servidor'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleChangePassword} className="flex flex-col gap-4">
      <p className="text-xs text-zinc-400">
        Actualiza tu contraseña de acceso. Deberás ingresar tu contraseña actual para confirmar el cambio.
      </p>

      <div className="flex flex-col gap-1">
        <label htmlFor="coach-current-password" className="text-xs text-zinc-400 font-semibold">
          Contraseña Actual
        </label>
        <div className="relative">
          <input
            id="coach-current-password"
            type={showCurrentPass ? 'text' : 'password'}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Ingresa tu contraseña actual"
            className="w-full bg-zinc-900 border border-zinc-800 focus:border-blue-500 rounded-lg px-3 py-2 pr-10 text-sm text-white outline-none transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowCurrentPass((prev) => !prev)}
            aria-label={showCurrentPass ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
          >
            {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex flex-col gap-1 w-full">
          <label htmlFor="coach-new-password" className="text-xs text-zinc-400 font-semibold">
            Nueva Contraseña
          </label>
          <div className="relative">
            <input
              id="coach-new-password"
              type={showNewPass ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full bg-zinc-900 border border-zinc-800 focus:border-blue-500 rounded-lg px-3 py-2 pr-10 text-sm text-white outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowNewPass((prev) => !prev)}
              aria-label={showNewPass ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1 w-full">
          <label htmlFor="coach-confirm-password" className="text-xs text-zinc-400 font-semibold">
            Confirmar Nueva Contraseña
          </label>
          <div className="relative">
            <input
              id="coach-confirm-password"
              type={showConfirmPass ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite la nueva contraseña"
              className="w-full bg-zinc-900 border border-zinc-800 focus:border-blue-500 rounded-lg px-3 py-2 pr-10 text-sm text-white outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPass((prev) => !prev)}
              aria-label={showConfirmPass ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-bold text-xs uppercase tracking-widest text-white transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 cursor-pointer"
      >
        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
        <span>{isSubmitting ? 'Actualizando...' : 'Cambiar Contraseña'}</span>
      </button>
    </form>
  );
}
