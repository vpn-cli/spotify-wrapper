// Looks for TEXT on the picture of the iPhone, up to 12 times. Twice at the same place: then nothing moves any more.
var before = '';
output.point = '';
for (var i = 0; i < 12 && !output.point; i++) {
  var point = json(http.get('http://127.0.0.1:3220/where?text=' + encodeURIComponent(TEXT)).body).point;
  if (point && point === before) output.point = point;
  before = point;
}
