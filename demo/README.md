# The demo

`docs/demo` is GrowDouble's own screens with a made-up garden, so anyone can try it in a browser. GitHub Pages serves it from the `docs` folder.

- `sample.js`: the sample garden, plants and care log, and hygrometer readings and leaf colors worked out from the clock, so the demo always looks live.
- `demo.js`: stands in for the server inside the page. Changes are kept only until the page is reloaded.
- `tour.js`: the guided tour and the Demo label.
- `photos/`: made-up camera pictures, drawn by `tools/photos.py`.
- `build.js`: runs the real server once on the sample data, keeps its answers, and copies the screens next to them.

After changing the screens or the sample, rebuild it with `node demo/build.js`.
