<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import Layout from '../layout/Layout.svelte'
  import Button from './Button.svelte'

  const { Story } = defineMeta({
    title: 'Core/Button',
    component: Button,
    parameters: { layout: 'padded' },
    render: template,
  })
</script>

{#snippet template(args: ComponentProps<typeof Button>)}
  <Layout>
    <Button {...args}>Show all</Button>
  </Layout>
{/snippet}

<Story name="Default" />
<Story name="Dimmed" args={{ dim: true }} />
<Story name="Disabled" args={{ disabled: true }} />
