import { logoUrl, type ServiceKey } from '../api/edcb'

export function StationLogo({ service }: { service: ServiceKey }) {
  // ロゴがない局では画像を隠す（場所は残して、局名の位置をそろえる）
  return <img src={logoUrl(service)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
}
