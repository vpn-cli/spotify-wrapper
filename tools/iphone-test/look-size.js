// Looks which size the widget gallery shows, up to 12 times. Twice the same: then nothing moves any more.
var before = '';
output.size = '';
for (var i = 0; i < 12 && !output.size; i++) {
  var size = json(http.get('http://127.0.0.1:3220/size').body).size;
  if (size && size === before) output.size = size;
  before = size;
}
