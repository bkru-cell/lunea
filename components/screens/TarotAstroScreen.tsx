$tPath = "D:\lunea\components\screens\TarotAstroScreen.tsx"
$t = Get-Content $tPath -Raw

$t = $t.Replace(
  "const [selectedFanCards, setSelectedFanCards] = useState<number[]>([]);",
  "const [selectedFanCards, setSelectedFanCards] = useState<number[]>([]);`n  const [shufflingFan, setShufflingFan] = useState(false);"
)

$t = $t.Replace(
  "const handleToggleFanCard = (cardId: number) => {",
  "const handleShuffleFan = () => {`n    if (loading || shufflingFan) return;`n    setSelectedFanCards([]);`n    setShufflingFan(true);`n    setTimeout(() => setShufflingFan(false), 650);`n  };`n`n  const handleToggleFanCard = (cardId: number) => {"
)

$t = $t.Replace(
  "if (loading) return;",
  "if (loading || shufflingFan) return;"
)

$t = $t.Replace(
  "transform: ``rotate(`${fc.rotate}) translateY(`${",
  "transform: shufflingFan ? ``rotate(`${(index - 3) * 2}deg) translateX(`${(3 - index) * 26}px) scale(0.96)`` : ``rotate(`${fc.rotate}) translateY(`${"
)

$t = $t.Replace(
  "              </div>`n            </div>`n`n            <button",
  "              </div>`n              <div className=`"text-center pt-1`">`n                <button`n                  type=`"button`"`n                  disabled={loading || shufflingFan}`n                  onClick={handleShuffleFan}`n                  className=`"inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#141833] border border-[#E6C27A]/30 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] disabled:opacity-50`"`n                >`n                  <span>{shufflingFan ? 'Тасую колоду...' : 'Перемешать колоду'}</span>`n                </button>`n              </div>`n            </div>`n`n            <button"
)

Set-Content $tPath $t -NoNewline

git add . ; git commit -m "feat: full 78-card Rider-Waite Tarot deck and deck shuffle animation" ; git push