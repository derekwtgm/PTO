#!/bin/sh
# S1 review re-runs with build bb17b5fe2b7fc0b3
S=<scratch>/S1
cd <em537>/source
$S/regress.sh G tests/v514.test.js tests/v517.test.js tests/v518.test.js tests/v53.test.js tests/v536_hu.test.js tests/v55.test.js tests/v52.test.js tests/v520_hu.test.js tests/v515.test.js tests/v516.test.js tests/v510.test.js tests/v571.test.js tests/v58.test.js
$S/regress.sh H tests/v34.test.js tests/v35.test.js tests/v36.test.js tests/v37.test.js tests/v38.test.js tests/v39.test.js tests/v40.test.js tests/v41.test.js tests/v42.test.js tests/v43.test.js tests/v44.test.js tests/v45.test.js tests/v46.test.js tests/v47.test.js tests/v511.test.js tests/v520_js.test.js tests/v520_native.test.js tests/v521_import.test.js tests/v522.test.js tests/v54.test.js
echo done > $S/review.done
