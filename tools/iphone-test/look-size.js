// Looks which size the widget gallery shows, up to 12 times. Twice the same: then nothing moves any more.
// `way` says where the size NAME is from there: on, back, or nothing when the picture is not clear.
var before = '';
output.size = '';
for (var i = 0; i < 12 && !output.size; i++) {
  var size = json(http.get('http://127.0.0.1:3220/size').body).size;
  if (size && size === before) output.size = size;
  before = size;
}
var order = { small: 1, medium: 2, large: 3 };
var steps = output.size ? order[NAME] - order[output.size] : 0;
output.way = steps > 0 ? 'on' : steps < 0 ? 'back' : '';
