<script lang="ts">
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { act } from '#lib/actions.js';
	let { data, form } = $props();
	let username = $state(''), password = $state(''), el = $state<HTMLFormElement>();
	async function demo() { username = 'ga'; password = data.pass; await tick(); el?.requestSubmit(); }
</script>
<div class="login-wrap"><form class="card masuk" method="POST" use:enhance={act({ quiet: true })} bind:this={el}>
	<div class="row" style="gap: 18px"><img src="/brand/danantara.png" alt="Danantara Indonesia" style="height: 26px" /><img src="/brand/plniconplus.png" alt="PLN Icon Plus" style="height: 34px" /></div>
	<h1 style="font-size: 20px; line-height: 1.3">Sistem Pemantauan Kualitas<br />Fasilitas WiFi per Lantai<br />dengan Tes Otomatis</h1>
	{#if form?.err}<div class="flash err" role="alert">{form.err}</div>{/if}
	<label class="field"><span>Username</span><input class="input" name="username" autocomplete="username" bind:value={username} required /></label>
	<label class="field"><span>Kata sandi</span><input class="input" name="password" type="password" autocomplete="current-password" bind:value={password} required /></label>
	<button class="btn primary lg">Masuk</button>
	{#if data.demo}<button type="button" class="btn lg" onclick={demo}>Masuk ke demo</button>{/if}
</form></div>
