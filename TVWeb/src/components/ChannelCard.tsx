import { logoUrl, type Service } from '../api/edcb'
import { liveUrl } from '../lib/launcher'
import type { OnAir } from '../lib/programs'
import { formatTime } from '../lib/time'

export function ChannelCard({ service, onAir, now }: { service: Service; onAir?: OnAir; now: number }) {
  return (
    <a className="card" href={liveUrl(service)}>
      <span className="station">
        {/* ロゴがない局では画像を隠す */}
        <img src={logoUrl(service)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
        {service.service_name}
      </span>
      <span className="title">{onAir?.title || '番組情報なし'}</span>
      {onAir && (
        <span className="time">
          {formatTime(onAir.start)} 〜 {onAir.end !== undefined && formatTime(onAir.end)}
        </span>
      )}
      {onAir?.end !== undefined && <progress max={onAir.end - onAir.start} value={now - onAir.start} />}
    </a>
  )
}
