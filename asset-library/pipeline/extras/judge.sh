#!/bin/zsh
# Two finished figures photographed alike for judges who have not seen the build: the same six looks of each, names hidden.
#   judge.sh <id> <other> <folder> [Clip@seconds]     the other is a figure already in the crowd
# <folder>/a and <folder>/b each hold one.jpg and two.jpg, in opposite orders. Give a judge one of them and nothing else.
# <folder>/key.txt says who is who. Needs what stills.mjs needs: a dev server at STAGE_BASE and a Chrome at STAGE_CDP_PORT.
set -e -o pipefail
B=${0:a:h}; REPO=${0:a:h:h:h:h}; O=${3:?usage: judge.sh <id> <other> <folder> [Clip@seconds]}; O=${O:a}; MOVE=${4:-Idle@0.5}
T=$(mktemp -d); trap 'rm -rf $T' EXIT
mkdir -p $O/a $O/b; cd $REPO
shot() { # id, name of the pictures
  local looks=("${(@f)$(node -e '
    const h = JSON.parse(require("fs").readFileSync(process.argv[1])).height, n = (v) => v.toFixed(3)
    const body = (x, z) => `0,${n(h * 0.49)},0:${n(x * h * 1.95)},${n(h * 0.49 + 0.12)},${n(z * h * 1.95)}`
    const face = (x, z) => `0,${n(h * 0.935)},0.02:${n(x)},${n(h * 0.935 + 0.02)},${n(z)}`
    console.log([body(0, 1), body(0.71, 0.71), body(-0.6, -0.8)].join("|"))
    console.log([face(0, 0.95), face(0.62, 0.72), face(-0.93, 0.2)].join("|"))
  ' asset-library/characters/$1/figure.json)}")
  node $B/stills.mjs $1 $T/$2-body.jpg 3 "$looks[1]" "$MOVE"
  node $B/stills.mjs $1 $T/$2-face.jpg 3 "$looks[2]" "Idle@0.5"
}
one=$1 two=$2; if (( RANDOM % 2 )); then one=$2 two=$1; fi
shot $one one; shot $two two
uv run -q --no-project --python 3.12 --with pillow python $B/judge_sheet.py $T $O/a
cp $O/a/one.jpg $O/b/two.jpg; cp $O/a/two.jpg $O/b/one.jpg
print "a: one is $one, two is $two\nb: one is $two, two is $one" > $O/key.txt
print "$O/a and $O/b are ready. Keep key.txt from the judges"
