import { mount } from '@vue/test-utils'
import { expect } from 'vitest'

export const check = () => expect(mount({ template: '<p />' }).text()).toBe('Reolen er tom')
