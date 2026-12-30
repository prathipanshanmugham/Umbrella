#!/bin/bash
# syntax check of all source files concatenated
cat src/*.js > /tmp/all.js
if ! grep -q "__END_IIFE__" /tmp/all.js; then echo '})();' >> /tmp/all.js; fi
node --check /tmp/all.js && echo "syntax ok: $(wc -l < /tmp/all.js) lines, $(wc -c < /tmp/all.js) bytes"
