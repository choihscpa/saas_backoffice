import { TravelClaimsClient } from './TravelClaimsClient'

export const metadata = { title: '출장비 청구 | 백오피스' }

export default function TravelClaimsPage() {
  return <TravelClaimsClient mode="create" />
}
