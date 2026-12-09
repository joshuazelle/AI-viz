import { mount } from 'svelte'
import './app.css'

const view = new URLSearchParams(location.search).get('view')
const { default: App } = view === 'talk'
  ? await import('./refusal/Talk.svelte')
  : view === 'refusal'
    ? await import('./refusal/Refusal.svelte')
    : view === 'tokens' || view === 'averages'
      ? await import('./App.svelte')
      : await import('./lib/Atlas.svelte')

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
