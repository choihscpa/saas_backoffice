import { TravelClaimsClient } from '../TravelClaimsClient'

export const metadata = { title: '출장비 청구목록 | 백오피스' }

export default function TravelClaimListPage() {
  return <TravelClaimsClient mode="list" />
}
