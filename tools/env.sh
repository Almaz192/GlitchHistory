# Glitch History: окружение. Запуск (из папки GlitchHistory):  source tools/env.sh
# Общие инструменты (ffmpeg, Blender, временная папка Remotion <ROOT>/remotion-tmp) берём из соседнего набора
# <ROOT>/Generations (все каналы лежат рядом в одной папке <ROOT>): tools/bin там общий.
GH_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$GH_ROOT/../Generations/tools/env.sh"
export GH_ROOT
