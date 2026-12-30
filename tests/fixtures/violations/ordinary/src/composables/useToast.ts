import { readonly, ref } from 'vue'
import { appVersion } from '../data/version'
import { shorten } from '../logic/shorten'
import { shelf } from '../texts/shelf'

const message = ref('')

export function useToast() {
  const showFailure = () => {
    message.value = `${shorten(shelf.failed)} (${appVersion})`
  }
  return { message: readonly(message), showFailure }
}
