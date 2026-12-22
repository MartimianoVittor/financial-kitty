import {
  BASIC_CATEGORY_TEMPLATE,
  CategoryTemplateUnavailableError,
} from '../domain/categories/category-template.js';

export function renderCategoryTemplateDialog(
  section,
  { applyTemplate, onApplied, onUnavailable, onDismissed },
) {
  const trigger = section.querySelector('#category-template-open');
  const dialog = section.querySelector('#category-template-dialog');
  const form = section.querySelector('#category-template-form');
  const fields = section.querySelector('#category-template-fields');
  const preview = section.querySelector('#category-template-list');
  const submit = section.querySelector('#category-template-apply');
  const cancel = section.querySelector('#category-template-cancel');
  const status = section.querySelector('#category-template-status');

  for (const { name } of BASIC_CATEGORY_TEMPLATE) {
    const item = document.createElement('li');
    item.textContent = name;
    preview.append(item);
  }

  trigger.addEventListener('click', () => {
    submit.disabled = false;
    status.textContent = '';
    status.classList.remove('feedback-error');
    dialog.showModal();
    cancel.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled || submit.disabled) {
      return;
    }

    fields.disabled = true;
    status.classList.remove('feedback-error');
    status.textContent = 'Aplicando modelo…';
    try {
      await applyTemplate();
      await onApplied();
      dialog.close();
    } catch (error) {
      status.classList.add('feedback-error');
      if (error instanceof CategoryTemplateUnavailableError) {
        submit.disabled = true;
        status.textContent = 'Já existem categorias cadastradas. A lista foi atualizada.';
        await onUnavailable();
      } else {
        status.textContent = 'Não foi possível aplicar o modelo. Tente novamente.';
      }
    } finally {
      fields.disabled = false;
      if (dialog.open) {
        (submit.disabled ? cancel : submit).focus();
      }
    }
  });

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (fields.disabled) {
      event.preventDefault();
    }
  });
  dialog.addEventListener('close', onDismissed);
}
