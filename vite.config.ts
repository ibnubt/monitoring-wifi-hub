import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	ssr: { noExternal: ['svelte-sonner'] },
	optimizeDeps: { include: ['gsap', 'echarts/core', 'echarts/charts', 'echarts/components', 'echarts/renderers', 'nprogress'] },
	plugins: [
		sveltekit({
			compilerOptions: { runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true) },
			adapter: adapter()
		})
	]
});
