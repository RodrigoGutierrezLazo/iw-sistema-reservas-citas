import Swal from 'sweetalert2';
import { toast } from 'react-toastify';

export function notifySuccess(msg) {
  toast.success(msg);
}

export function notifyError(msg) {
  toast.error(msg);
}

export function notifyInfo(msg) {
  toast.info(msg);
}

export async function confirmAction({
  title,
  text,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  withInput = false,
  inputLabel = 'Motivo',
  inputPlaceholder = 'Describe brevemente el motivo...',
  isDestructive = true,
  target,
}) {
  const result = await Swal.fire({
    titleText: title,
    text,
    icon: isDestructive ? 'warning' : 'question',
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: isDestructive,
    ...(target ? { target, topLayer: typeof target.showPopover === 'function', keydownListenerCapture: true } : {}),
    ...(withInput
      ? {
          input: 'text',
          inputLabel,
          inputPlaceholder,
        }
      : {}),
    confirmButtonColor: isDestructive ? '#b91c1c' : '#0f6a77',
    cancelButtonColor: '#64748b',
  });

  return {
    confirmed: result.isConfirmed,
    value: typeof result.value === 'string' ? result.value : '',
  };
}
