#!/bin/zsh
# Runs one of these scripts. THALBERN_WORK is the folder the working files go in.
export D20_REPO=${D20_REPO:-${0:a:h:h:h:h:h:h}} THALBERN_WORK=${THALBERN_WORK:?name a working folder}
exec uv run -q --no-project --python 3.12 --with-requirements ${0:a:h}/requirements.txt python "$@"
