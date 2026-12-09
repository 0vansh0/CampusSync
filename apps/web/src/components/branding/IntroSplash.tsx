import { useEffect, useState, type CSSProperties } from 'react'

const letters = Array.from({ length: 9 }, (_, index) => ({
  src: `/images/intro/l${index}.png`,
  style: {
    left: ['2.467%', '12.049%', '23.435%', '35.958%', '44.307%', '53.416%', '61.670%', '79.222%', '88.710%'][index],
    top: index === 0 || index === 8 ? '83.750%' : '84.000%',
    width: ['9.393%', '10.721%', '11.195%', '7.590%', '8.349%', '7.780%', '17.078%', '8.539%', '8.918%'][index],
    height: index === 0 || index === 8 ? '14.000%' : index === 4 || index === 5 || index === 6 ? '13.750%' : '13.500%',
    '--i': index,
  } as CSSProperties & { '--i': number },
}))

export function IntroSplash() {
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible, setVisible] = useState(!reducedMotion)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    if (reducedMotion) return
    const exitTimer = window.setTimeout(() => setExiting(true), 3400)
    const removeTimer = window.setTimeout(() => setVisible(false), 4350)
    const finish = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setExiting(true)
      }
    }
    document.addEventListener('keydown', finish)
    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(removeTimer)
      document.removeEventListener('keydown', finish)
    }
  }, [reducedMotion])

  if (!visible) return null

  return <div
    className={`campussync-intro${exiting ? ' out' : ''}`}
    role="button"
    tabIndex={0}
    aria-label="CampusSync logo reveal. Press Enter or Space to skip."
    onClick={() => setExiting(true)}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        setExiting(true)
      }
    }}
  >
    <div className="campussync-intro__stage run" aria-hidden="true">
      <div className="campussync-intro__halo" />
      <div className="campussync-intro__ring" />
      <img className="campussync-intro__piece campussync-intro__navy" src="/images/intro/shield_navy.png" alt="" />
      <img className="campussync-intro__piece campussync-intro__blue" src="/images/intro/shield_blue.png" alt="" />
      <img className="campussync-intro__piece campussync-intro__cap" src="/images/intro/cap.png" alt="" />
      {letters.map(letter => <img key={letter.src} className="campussync-intro__piece campussync-intro__letter" src={letter.src} style={letter.style} alt="" />)}
      <div className="campussync-intro__tag">IIT Patna · Immersion Center</div>
    </div>
    <div className="campussync-intro__bar" />
    <p className="campussync-intro__skip">Click anywhere to skip</p>
  </div>
}
