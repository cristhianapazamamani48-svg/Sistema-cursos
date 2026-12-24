import React, { useState, useEffect } from 'react';
import {
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { api } from './api';

export type AuthRecoveryRoute = 'forgot' | 'reset' | 'verify';

interface AuthRecoveryViewProps {
  mode: AuthRecoveryRoute;
  initialToken?: string | null;
  onBackToLogin: () => void;
  onGoHome: () => void;
}

export default function AuthRecoveryView({
  mode,
  initialToken = null,
  onBackToLogin,
  onGoHome,
}: AuthRecoveryViewProps) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [verifyChecked, setVerifyChecked] = useState(false);

  useEffect(() => {
    setToken(initialToken || '');
    setStatus(null);
    setVerifyChecked(false);
  }, [mode, initialToken]);

  // Al entrar a /verificar-correo?token=..., validar automáticamente
  useEffect(() => {
    if (mode !== 'verify' || !initialToken || verifyChecked) return;
    setVerifyChecked(true);
    setSubmitting(true);
    api('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: initialToken }),
      skipAuthRedirect: true,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || 'No se pudo verificar el correo electrónico.');
        }
        setStatus({
          type: 'success',
          message: data.message || 'Correo electrónico verificado exitosamente.',
        });
      })
      .catch((err: any) => {
        setStatus({
          type: 'error',
          message: err?.message || 'El enlace es inválido o ha expirado.',
        });
      })
      .finally(() => {
        setSubmitting(false);
      });
  }, [mode, initialToken, verifyChecked]);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
        skipAuthRedirect: true,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo procesar la solicitud.');
      }
      setStatus({
        type: 'success',
        message:
          data.message ||
          'Si el correo se encuentra registrado, recibirás un enlace para restablecer tu contraseña.',
      });
    } catch (err: any) {
      setStatus({
        type: 'error',
        message: err?.message || 'Ocurrió un error al solicitar el enlace.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setStatus({
        type: 'error',
        message: 'La nueva contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({
        type: 'error',
        message: 'Las contraseñas no coinciden.',
      });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await api('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: token.trim(),
          newPassword,
          confirmPassword,
        }),
        skipAuthRedirect: true,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo restablecer la contraseña.');
      }
      setStatus({
        type: 'success',
        message:
          data.message ||
          'Tu contraseña ha sido restablecida y se cerraron todas tus sesiones activas.',
      });
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setStatus({
        type: 'error',
        message: err?.message || 'El enlace es inválido o ha expirado.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await api('/api/auth/request-verification', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
        skipAuthRedirect: true,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo enviar el enlace de verificación.');
      }
      setStatus({
        type: 'success',
        message:
          data.message ||
          'Si el correo está registrado y pendiente de verificación, te enviamos un enlace.',
      });
    } catch (err: any) {
      setStatus({
        type: 'error',
        message: err?.message || 'Error al solicitar verificación.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4 sm:p-8 animate-fade-in">
      <div className="w-full max-w-md bg-white border border-[#D1D5DB] rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#555861] hover:text-[#F2412C] transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Inicio</span>
          </button>

          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#F4F5F7] text-[#555861] border border-[#E4E6EA]">
            Seguridad de Cuenta
          </span>
        </div>

        {/* Cabecera */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-[#2B2D33] border-2 border-[#F2412C] flex items-center justify-center text-white mx-auto shadow-sm">
            {mode === 'verify' ? (
              <ShieldCheck className="w-7 h-7 text-[#F2412C]" />
            ) : mode === 'reset' ? (
              <KeyRound className="w-7 h-7 text-[#F2412C]" />
            ) : (
              <Mail className="w-7 h-7 text-[#F2412C]" />
            )}
          </div>
          <h1 className="text-xl font-black text-[#2B2D33]">
            {mode === 'forgot'
              ? 'Recuperar Contraseña'
              : mode === 'reset'
                ? 'Restablecer Contraseña'
                : 'Verificar Correo Electrónico'}
          </h1>
          <p className="text-xs text-[#636870] leading-relaxed">
            {mode === 'forgot'
              ? 'Ingresa tu correo electrónico y te enviaremos un enlace de un solo uso válido por 1 hora.'
              : mode === 'reset'
                ? 'Crea una nueva contraseña segura. Al confirmar, se cerrarán todas tus sesiones activas.'
                : initialToken
                  ? 'Validando tu dirección de correo electrónico...'
                  : 'Solicita un nuevo enlace de verificación para tu cuenta.'}
          </p>
        </div>

        {/* Estado / Alerta */}
        {status && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-start gap-2.5 ${
              status.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {status.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{status.message}</span>
          </div>
        )}

        {/* Formulario: Solicitar recuperación */}
        {mode === 'forgot' && (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">
                Correo Electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu-correo@ejemplo.com"
                className="w-full bg-[#F8F9FA] text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-[#F2412C] hover:bg-[#D93522] disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md shadow-[#F2412C]/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{submitting ? 'Enviando...' : 'Enviar enlace de recuperación'}</span>
            </button>
          </form>
        )}

        {/* Formulario: Restablecer clave */}
        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            {!initialToken && (
              <div>
                <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">
                  Token de recuperación
                </label>
                <input
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Pega el token del enlace"
                  className="w-full bg-[#F8F9FA] text-[#2B2D33] text-xs font-mono rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">
                Nueva Contraseña (mínimo 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#F8F9FA] text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">
                Confirmar Nueva Contraseña
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#F8F9FA] text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token.trim()}
              className="w-full py-3 bg-[#F2412C] hover:bg-[#D93522] disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-md shadow-[#F2412C]/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>{submitting ? 'Actualizando...' : 'Guardar nueva contraseña'}</span>
            </button>
          </form>
        )}

        {/* Verificación de correo */}
        {mode === 'verify' && (
          <div className="space-y-4">
            {submitting && initialToken && (
              <div className="py-4 flex items-center justify-center gap-2 text-xs font-bold text-[#555861]">
                <Loader2 className="w-4 h-4 animate-spin text-[#F2412C]" />
                <span>Verificando enlace...</span>
              </div>
            )}

            {(!initialToken || status?.type === 'error') && (
              <form onSubmit={handleRequestVerification} className="space-y-3 pt-2 border-t border-[#E4E6EA]">
                <label className="text-xs font-bold text-[#2B2D33] block">
                  Reenviar enlace de verificación
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu-correo@ejemplo.com"
                  className="w-full bg-[#F8F9FA] text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-[#2B2D33] hover:bg-[#1E2024] disabled:opacity-50 text-white rounded-xl font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar enlace de verificación</span>
                </button>
              </form>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[#E4E6EA] text-center">
          <button
            type="button"
            onClick={onBackToLogin}
            className="text-xs font-bold text-[#F2412C] hover:underline cursor-pointer"
          >
            Volver a Iniciar Sesión
          </button>
        </div>
      </div>
    </div>
  );
}
