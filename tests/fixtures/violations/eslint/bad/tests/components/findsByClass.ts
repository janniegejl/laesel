import { mount } from '@vue/test-utils'

export const toast = () => mount({ template: '<p />' }).find('p .app-toast')
