# Elite Line website

Client preview of a one-page site with a 3D ship that follows the scroll.

- `index.html`: page content and styles
- `scene.js`: 3D scene, camera path and motion (Three.js 0.159, GSAP 3.12)
- `harbour.jpg`: still picture for devices without WebGL

No build step. To run it locally: `python3 -m http.server`, then open http://localhost:8000.

Before launch: replace the sample vessels, confirm the email domain, and remove the `noindex` tag in `index.html`.
