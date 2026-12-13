export default function Poster() {
  return (
    <aside className="poster" aria-hidden="true">
      <div className="brand"><img src="/favicon.svg" alt="" />Evently</div>
      <p>Life sounds<br />better <em>live.</em></p>
      <svg viewBox="0 0 620 480" preserveAspectRatio="xMaxYMax slice" className="print">
        <defs>
          <pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.2" fill="#ffcb98"/>
          </pattern>
          <pattern id="bars" width="26" height="40" patternUnits="userSpaceOnUse">
            <path stroke="#201837" strokeWidth="3" d="M2 0v40m14 0V0m5 0v40"/>
            <path stroke="#201837" d="M6 0v40m3 0V0m2 0v40m13 0V0"/>
          </pattern>
          <path id="spark" d="M0-45Q3-3 38 0 3 3 0 45-3 3-38 0-3-3 0-45" />
        </defs>
        <circle cx="365" cy="342" r="292" fill="#fa584e"/>
        <circle cx="365" cy="342" r="283" fill="url(#dots)" opacity=".55"/>
        <path d="M-20 420 650 140v380H-20" fill="#9f8aff"/>
        <g transform="translate(402 291) rotate(-26)">
          <circle r="224" fill="#161429"/>
          {Array.from({length: 31}, (_, i) =>
            <circle key={i} r={95+i*4} fill="none" stroke="#484059" strokeWidth={i%6 ? 1 : 2} />
          )}
          <path d="M0 0-64-210Q0-230 64-210L-64 210Q0 230 64 210Z" fill="#dfd0ff" opacity=".13"/>
          <circle r="88" fill="#ffafbb"/>
          <circle r="78" stroke="#201837" fill="none" />
          <path d="M-52-19h104M-42-28h84M-26 35h52" stroke="#201837" strokeWidth="4"/>
          <circle r="10" fill="#201837"/>
        </g>
        <g transform="translate(22 244) rotate(-18)">
          <path fill="#201837" transform="translate(0 12)" d="M0 0h352v170H0z"/>
          <path fill="#ffe49b" d="M0 0h352v68a17 17 0 0 0 0 34v68H0v-68a17 17 0 0 0 0-34Z"/>
          <path d="M259 0v170" stroke="#201837" strokeWidth="3" strokeDasharray="7 6"/>
          <path d="M36 22h198v126H36z" stroke="#201837" strokeWidth="2" fill="none"/>
          <rect width="125" height="40" transform="translate(323 22) rotate(90)" fill="url(#bars)"/>
          <g fill="#201837" fontFamily="Arial" fontWeight="900" textAnchor="middle">
            <text x="135" y="50" letterSpacing="5" fontSize="14">ADMIT ONE</text>
            <text x="135" y="106" fontSize="58" letterSpacing="-4">LIVE</text>
            <path d="M55 128h160" stroke="#201837" strokeWidth="5"/>
          </g>
        </g>
        <use href="#spark" x="530" y="63" fill="#ffe49b"/>
        <use href="#spark" transform="translate(584 90) scale(.46)" fill="white"/>
        <use href="#spark" x="126" y="109" fill="#ffacbb"/>
        <use href="#spark" x="462" y="411" fill="white"/>
        <g stroke="#ffe49b" strokeWidth="6" strokeLinecap="round">
          <path d="m42 201-34-13m50-6-24-35m47 24-5-20"/>
        </g>
      </svg>
    </aside>
  )
}
