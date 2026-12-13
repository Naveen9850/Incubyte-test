const palettes = {
  concert: ['#ff836b', '#251a3e', '#ffe999'],
  conference: ['#b7acff', '#3c2888', '#fff4cc'],
  sports: ['#b4efb1', '#174b46', '#ff915e'],
  theatre: ['#ffc1d4', '#871b42', '#ffe5a0'],
}

export default function EventArt({ category }) {
  const [paper, ink, accent] = palettes[category] || palettes.concert
  return (
    <svg aria-hidden="true" viewBox="0 0 400 155" preserveAspectRatio="xMidYMid slice" className="event-art">
      <rect width="400" height="155" fill={paper} />
      <path d="M0 148 400 0v155H0" fill={accent} />
      {category === 'sports' ? (
        <g transform="translate(264 85) rotate(26)" stroke={ink} strokeWidth="6" fill="none">
          <circle r="98" fill={paper} />
          <path d="M-98 0H98M0-98V98M-63-75Q22 0-63 75M63-75Q-22 0 63 75" />
        </g>
      ) : category === 'conference' ? (
        <g fill="none" stroke={ink} strokeWidth="6">
          {Array.from({ length: 13 }, (_, i) => (
            <rect key={i} x="200" y="-6" width="161" height="161" rx="22" transform={`translate(${-i*9} 0) rotate(${i*5} 280 75)`} />
          ))}
        </g>
      ) : category === 'theatre' ? (
        <g fill={ink}>
          <path d="M0 0H400V155H340Q365 90 383 81Q246 89 200 4Q144 89 17 81Q40 90 60 155H0Z" />
          <path d="m205 43 12 40 40 12-40 9-12 40-11-40-40-9 40-12Z" />
        </g>
      ) : (
        <g transform="translate(269 84)">
          <circle r="114" fill={ink}/>
          {Array.from({ length: 12 }, (_, i) => <circle key={i} r={46+i*5} stroke={paper} opacity=".34" fill="none" />)}
          <circle r="40" fill={paper}/><circle r="7" fill={ink}/>
        </g>
      )}
      <path d="M93 60Q95 97 130 99Q95 101 93 138Q91 101 56 99Q91 97 93 60" fill="white" />
    </svg>
  )
}
