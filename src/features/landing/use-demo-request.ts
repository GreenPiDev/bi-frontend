import { useMutation } from '@tanstack/react-query';
import { createContactSubmission, type ContactSubmissionInput } from '../../lib/api';
import type { DemoRequestFormValues } from './schemas';

const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
const SUBMIT_ERROR = 'Talep gönderilemedi, lütfen daha sonra tekrar deneyin.';

/** Backend'e dokunmaz - formlar dogrudan web3forms.com'a (3. parti form->email servisi)
 * post eder, sonuc mevcut Mail modulunden gecmez. access_key public/client-side kullanim
 * icin tasarlanmistir (web3forms'un kendi modeli), gizli bir sunucu sirri degildir.
 * Hem tanitim sayfasindaki "Demo Iste" formu hem suresi dolan demo hesabinin "Beni arayin"
 * talebi (features/demo-account) ayni kanali kullanir. */
export async function submitToWeb3Forms(fields: Record<string, string>): Promise<void> {
  const accessKey = import.meta.env.VITE_WEB3FORMS_ACCESS_KEY;
  if (!accessKey) {
    throw new Error(SUBMIT_ERROR);
  }
  const response = await fetch(WEB3FORMS_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ access_key: accessKey, ...fields }),
  });
  const data: unknown = await response.json().catch(() => null);
  const success =
    response.ok &&
    typeof data === 'object' &&
    data !== null &&
    (data as { success?: boolean }).success === true;
  if (!success) {
    throw new Error(SUBMIT_ERROR);
  }
}

/** Sends the form to both channels: the e-mail (web3forms) and our own backend, so it
 * also shows up in the super admin "Iletisim Talepleri" page. The visitor sees success
 * if at least one channel accepted it - a single failing channel is not their problem. */
export async function submitContactForm(
  submission: ContactSubmissionInput,
  emailFields: { subject: string; from_name: string },
): Promise<void> {
  const results = await Promise.allSettled([
    createContactSubmission(submission),
    submitToWeb3Forms({
      ...emailFields,
      name: submission.name,
      ...(submission.company !== undefined ? { company: submission.company || '—' } : {}),
      email: submission.email,
      phone: submission.phone || '—',
      message: submission.message || '—',
    }),
  ]);
  if (results.every((result) => result.status === 'rejected')) {
    throw new Error(SUBMIT_ERROR);
  }
}

export function useDemoRequestMutation() {
  return useMutation({
    mutationFn: (values: DemoRequestFormValues) =>
      submitContactForm(
        {
          source: 'LANDING_DEMO_REQUEST',
          name: values.name,
          company: values.company ?? '',
          email: values.email,
          phone: values.phone,
          message: values.message,
        },
        { subject: `PiLens demo talebi - ${values.company}`, from_name: 'PiLens Tanıtım Sayfası' },
      ),
  });
}
