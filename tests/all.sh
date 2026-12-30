#!/bin/bash
# Runs every suite, two at a time (about 12 minutes). One line each in tests/out/all.log.
# First time: pip install -r tests/requirements.txt && playwright install chromium && npm install --prefix tests
cd "$(dirname "$0")/.."; mkdir -p tests/out; : > tests/out/all.log
one() { n=$(echo "$1" | tr ' /' '__'); timeout 420 $1 > tests/out/$n.log 2>&1; echo "$1 => exit $? | $(tail -1 tests/out/$n.log | cut -c1-200)" >> tests/out/all.log; }
export -f one
printf '%s\n' "node tests/core_cases.js" "python3 tests/t1_crawl.py -p" "python3 tests/t2_forms.py -p" "python3 tests/t3_a.py" "python3 tests/t3_b.py" "python3 tests/t3_c.py" "python3 tests/t3_d.py" "python3 tests/t3_e.py" "python3 tests/t3_p.py" "python3 tests/t3_tour.py" "python3 tests/t4_a.py" "python3 tests/t4_b.py" "python3 tests/t4_c.py" "python3 tests/t4_pdf.py" "python3 tests/t3_a_ph.py" "python3 tests/t3_b_ph.py" "python3 tests/t6_frame.py" "python3 tests/t7_width.py" "python3 tests/t8_oldstate.py" "python3 tests/t9_calc.py" "python3 tests/t9_variants.py" "python3 tests/t9_margin.py" "python3 tests/t9_live.py" "python3 tests/t10_match.py" "python3 tests/t11_close.py" "python3 tests/t12_auto.py" "python3 tests/t13_fill.py" "python3 tests/t14_goals.py" "python3 tests/t15_move.py" "python3 tests/t4_scan.py" "python3 tests/s1_api.py" "python3 tests/s2_page.py" "python3 tests/s3_camera.py" "python3 tests/s4_tabs.py" "python3 tests/s5_connect.py" "python3 tests/s6_media.py" "python3 tests/s7_push.py" | xargs -P 2 -I{} bash -c 'one "{}"'
echo ALLDONE >> tests/out/all.log; cat tests/out/all.log
