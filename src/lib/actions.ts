// Pembungkus use:enhance: tombol berputar saat mengirim, notifikasi memproses → berhasil/gagal.
import { toast } from 'svelte-sonner';
import type { SubmitFunction } from '$app/forms';
type Data = Record<string, unknown> | undefined;
export function act(o: { quiet?: boolean; reset?: boolean; onSuccess?: (d: Data) => void } = {}): SubmitFunction {
	return ({ formElement, submitter }) => {
		formElement.setAttribute('aria-busy', 'true'); submitter?.setAttribute('data-loading', '');
		const id = o.quiet ? undefined : toast.loading('Memproses…');
		return async ({ result, update }) => {
			await update({ reset: o.reset ?? true });
			formElement.removeAttribute('aria-busy'); submitter?.removeAttribute('data-loading');
			const d = (result as { data?: Data }).data;
			if (result.type === 'success' || result.type === 'redirect') {
				if (id !== undefined) d?.ok ? toast.success(d.ok as string, { id }) : toast.dismiss(id);
				o.onSuccess?.(d);
			} else if (!o.quiet) toast.error((d?.err as string) ?? (result as { error?: { message?: string } }).error?.message ?? 'Belum berhasil diproses', { id });
		};
	};
}
