# Waits until the page's own style sheets hold the try. $1: the port.
for turn in $(seq 60); do
  for sheet in $(curl -s "http://127.0.0.1:${1:-3000}/" | grep -oE '/_next/static/[^"\\]+\.css[^"\\]*' | sort -u); do
    curl -s "http://127.0.0.1:${1:-3000}$sheet"
  done | grep -q 'strip-try' && echo "The try is on the page after $turn turns" && exit 0
  sleep 2
done
echo 'The try never came'; exit 1
