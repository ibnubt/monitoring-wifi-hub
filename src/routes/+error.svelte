<script lang="ts">
	import { page } from '$app/state';
</script>
<div class="login-wrap"><div class="card" style="padding: 32px; max-width: 420px; text-align: center"><h1 style="font-size: 22px">{page.status === 404 ? 'Halaman tidak ditemukan' : 'Halaman belum bisa dibuka'}</h1><p class="muted" style="margin: 8px 0 18px">{page.error?.message}</p><a class="btn primary" href="/">Kembali ke ringkasan</a></div></div>
