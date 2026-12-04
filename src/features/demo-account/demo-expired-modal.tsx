import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, LogOut } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../components/ui/button';
import { TextField } from '../../components/ui/text-field';
import { TextareaField } from '../../components/ui/textarea-field';
import { tr } from '../../i18n/tr';
import type { AuthenticatedUser } from '../../lib/api';
import { submitContactForm } from '../landing/use-demo-request';

const copy = tr.demoTrial.expired;

const callbackRequestSchema = z.object({
  phone: z.string().trim().min(1, copy.validation.phone).max(50),
  note: z.string().max(2000).optional().or(z.literal('')),
});

type CallbackRequestValues = z.infer<typeof callbackRequestSchema>;

interface DemoExpiredModalProps {
  user: AuthenticatedUser;
  onLogout: () => void;
}

/** Suresi dolan demo kullanicisina login sonrasi gosterilen, kapatilamayan modal: bizi
 * arayin (VITE_DEMO_CONTACT_PHONE setliyse) ya da "beni arayin" talebi birakin. Talep,
 * tanitim sayfasindaki "Demo Iste" formuyla ayni web3forms kanalindan ekibe ulasir. */
export function DemoExpiredModal({ user, onLogout }: DemoExpiredModalProps) {
  const contactPhone: string | undefined = import.meta.env.VITE_DEMO_CONTACT_PHONE;
  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="demo-expired-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-app-surface p-7 shadow-2xl"
      >
        <div className="flex flex-col items-center text-center">
          <h2 id="demo-expired-title" className="text-xl font-bold text-app-text">
            {copy.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-app-muted">{copy.message}</p>
          {contactPhone && (
            <p className="mt-4 text-sm font-semibold text-app-text">
              {copy.callUs}: {contactPhone}
            </p>
          )}
        </div>
        <CallbackRequestForm user={user} />
        <button
          type="button"
          onClick={onLogout}
          className="mx-auto mt-5 flex cursor-pointer items-center gap-2 text-sm font-semibold text-app-danger hover:underline"
        >
          <LogOut size={16} />
          {copy.logout}
        </button>
      </div>
    </div>
  );
}

function CallbackRequestForm({ user }: { user: AuthenticatedUser }) {
  const mutation = useMutation({
    mutationFn: (values: CallbackRequestValues) =>
      submitContactForm(
        {
          source: 'DEMO_EXTENSION_REQUEST',
          name: user.name,
          email: user.email,
          phone: values.phone,
          message: values.note,
        },
        {
          subject: `PiLens demo uzatma talebi - ${user.name}`,
          from_name: 'PiLens Demo Hesabı',
        },
      ),
  });
  const {
    register: registerField,
    handleSubmit,
    formState: { errors },
  } = useForm<CallbackRequestValues>({
    resolver: zodResolver(callbackRequestSchema),
    defaultValues: { phone: user.phone ?? '' },
  });

  if (mutation.isSuccess) {
    return (
      <div className="mt-6 flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
        <CheckCircle2 className="h-9 w-9 text-emerald-500" />
        <p className="mt-2 font-semibold text-app-text">{copy.successTitle}</p>
        <p className="mt-1 text-sm text-app-muted">{copy.successMessage}</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="mt-6 flex flex-col gap-3 border-t border-app-border pt-5"
      noValidate
    >
      <div>
        <p className="font-semibold text-app-text">{copy.requestTitle}</p>
        <p className="mt-0.5 text-sm text-app-muted">{copy.requestHint}</p>
      </div>
      {mutation.isError && <p className="text-sm text-app-danger">{copy.errorMessage}</p>}
      <TextField
        label={copy.phone}
        type="tel"
        required
        autoComplete="tel"
        error={errors.phone?.message}
        {...registerField('phone')}
      />
      <TextareaField
        label={copy.note}
        rows={2}
        error={errors.note?.message}
        {...registerField('note')}
      />
      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? copy.submitting : copy.submit}
      </Button>
    </form>
  );
}
