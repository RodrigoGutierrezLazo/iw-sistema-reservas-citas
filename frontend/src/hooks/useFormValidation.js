import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Validación progresiva alineada con modern-web-guidance (validate-input-after-interaction & forms):
 * - No muestra errores prematuros mientras el usuario escribe.
 * - Valida al salir del campo (blur) si hubo interacción.
 * - Limpia errores en input apenas el valor es válido.
 * - Al enviar (submit), valida todo y mueve foco al primer campo inválido.
 */
export function useFormValidation(formRef) {
  const [liveError, setLiveError] = useState('');
  const dirtyRef = useRef(new WeakMap());

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const getErrorEl = (el) => {
      const errId = el.dataset?.error;
      return errId ? document.getElementById(errId) : null;
    };

    const syncField = (el, announce = false) => {
      if (!el?.matches?.('input, select, textarea')) return;
      const errEl = getErrorEl(el);
      const isInvalid = !el.validity.valid;
      const errId = el.dataset?.error;

      el.classList.toggle('user-invalid-fallback', isInvalid);
      el.classList.toggle('user-valid-fallback', !isInvalid);
      el.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');

      if (errId) {
        const baseIds = (el.getAttribute('aria-describedby') || '')
          .split(/\s+/)
          .filter((id) => id && id !== errId);
        if (isInvalid) baseIds.push(errId);
        if (baseIds.length) el.setAttribute('aria-describedby', baseIds.join(' '));
        else el.removeAttribute('aria-describedby');
      }

      if (errEl) {
        errEl.hidden = !isInvalid;
        if (isInvalid && !errEl.dataset.staticMsg) {
          errEl.textContent = el.validationMessage;
        }
        if (announce && isInvalid) {
          setLiveError(errEl.textContent || el.validationMessage);
        } else if (!isInvalid) {
          setLiveError('');
        }
      }
    };

    const resetField = (el) => {
      if (!el?.matches?.('input, select, textarea')) return;
      dirtyRef.current.delete(el);
      el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
      el.setAttribute('aria-invalid', 'false');
      const errEl = getErrorEl(el);
      if (errEl) errEl.hidden = true;
    };

    // Inicializar estado accesible base
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (!el.hasAttribute('aria-invalid')) el.setAttribute('aria-invalid', 'false');
      const errEl = getErrorEl(el);
      if (errEl) errEl.hidden = true;
    });

    const onInput = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      el.setCustomValidity('');
      const st = dirtyRef.current.get(el) || { touched: false, blurred: false };
      st.touched = true;
      dirtyRef.current.set(el, st);
      if (st.blurred || el.getAttribute('aria-invalid') === 'true') {
        syncField(el, false);
      }
    };

    const onBlur = (e) => {
      const el = e.target;
      if (!el?.matches?.('input, select, textarea')) return;
      const st = dirtyRef.current.get(el) || { touched: false, blurred: false };
      st.blurred = true;
      dirtyRef.current.set(el, st);
      if (st.touched) {
        syncField(el, true);
      }
    };

    const onInvalid = (e) => {
      e.preventDefault();
      const el = e.target;
      dirtyRef.current.set(el, { touched: true, blurred: true });
      syncField(el, false);
    };

    const onReset = () => {
      form.querySelectorAll('input, select, textarea').forEach(resetField);
      setLiveError('');
    };

    form.addEventListener('input', onInput);
    form.addEventListener('blur', onBlur, true);
    form.addEventListener('invalid', onInvalid, true);
    form.addEventListener('reset', onReset);

    return () => {
      form.removeEventListener('input', onInput);
      form.removeEventListener('blur', onBlur, true);
      form.removeEventListener('invalid', onInvalid, true);
      form.removeEventListener('reset', onReset);
    };
  }, [formRef]);

  const validateAndFocus = useCallback(() => {
    const form = formRef.current;
    if (!form) return true;
    const valid = form.checkValidity();
    if (!valid) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) {
        firstInvalid.focus();
      }
    }
    return valid;
  }, [formRef]);

  return { liveError, validateAndFocus };
}
