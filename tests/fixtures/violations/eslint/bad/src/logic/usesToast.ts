import { useToast } from '../composables/useToast'

export const toastLength = () => useToast().value.length
