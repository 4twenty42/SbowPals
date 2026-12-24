# Make a pet for Snow Pals

**If the person hasn't described a pet yet, ask what they would like. Otherwise, make it.**

You design a **pet**: a small character that sits on the desktop in the snow, from the person's description. Your answer is
**one JSON object**. If you can make files, give it as a file called `my-pet.json`. If you can't, give it in one code block
they can copy. A short line before it is fine; nothing else goes inside it.

```
{ "pet": { ... } }
```

**The hat.** The app puts a red Christmas hat on every pet. Draw no hat, and keep the top of the head clear (a pair of ears
or horns either side is fine). You may say where the hat goes with `"hat": {"x": 32, "y": 18, "w": 24}` (the middle of its
brim and how wide it is). Leave `hat` out and the app works it out.

The pictures and `.json` files in `examples/` are pets from the app, to match in style. `pet-template.json` is the smallest pet
the app accepts.

## Pet

You describe shapes and what they are made of. The app draws them in 3D, lights them, adds the fur or the stitches, and
makes the pet blink, wave, sleep, talk and smile. You never write SVG, CSS or code.

### The sheet
64 by 64 units, seen from the front. `x` goes right, `y` goes down, middle line `x = 32`, feet at `y = 58`, nothing
higher than `y = 2`. `z` is towards you: 0 is the middle of the body, bigger is nearer. A shape is as deep as you say
with `depth` (half its thickness; left out, it is as deep as its shorter half).
The front of a shape is at `z + depth`, and whatever is nearer covers what is behind. The eyes, mouth and cheeks are drawn
last, over everything, so keep that part of the front clear and smooth.

### What makes a good one (all eight, every time)
1. **One idea, seen in a second.** Say it in three words ("knitted bunny", "mossy rock"). The outline alone should give it away.
2. **Mostly head.** Head and face fill about 60% of the height. Body small, feet stubby, arms tiny. Total 6 to 14 shapes (a mirrored one counts once); 48 is the most the app can draw, and there a mirrored one counts twice.
3. **Big face, low down.** Eyes 6 to 7.6 wide and 7.6 to 9 high, 7 to 9 from the middle line (so 14 to 18 apart), a little below the middle of the head. The mouth is 6.5 to 8 below the eyes' centre.
4. **One main material** that suits the idea, and at most two more for small parts.
5. **Two or three strong colours.** Mid-bright and warm. Not black, not white all over, not grey-brown: it must show on black and on white. A pale second colour is fine on a small part.
6. **Room for the hat.** Nothing tall in the middle of the head. Ears, horns or feelers go in a pair, marked `"part": "top"` with `"mirror": true`.
7. **Nothing thin.** At list size 2 units is one dot. No limb or stalk under 1.6 wide, no writing, no tiny pattern.
8. **Its own character.** Never a known cartoon, game, film or company character, and no logo.

### Shapes
```
{"type":"ellipse","cx":32,"cy":40,"rx":19,"ry":17,"depth":16,"color":"a"}
{"type":"box","x":12,"y":20,"w":40,"h":34,"r":13,"depth":15,"color":"a"}
{"type":"tube","x1":22,"y1":20,"x2":18,"y2":7,"r1":5,"r2":2,"color":"a"}      a rounded stick from one end to the other: ears, horns, tails, arms
{"type":"ring","cx":32,"cy":50,"rx":12,"ry":4,"thick":2,"color":"b"}
{"type":"polygon","points":[[32,2],[36,10],[28,10]],"depth":2,"r":1,"color":"b"}   a flat cut-out: stars, leaves, fins (at most 24 points)
```
In a `box`, `x` and `y` are its top left corner. `color` is always a name from `colors`.

Any shape can also have:

| Field | What it does |
| --- | --- |
| `z`, `z2` | How near it is (`z2` is the far end of a tube). To sit on the front of a body of depth 16, use `z` about 13 |
| `material` | `clay`, `fur`, `knit`, `glass`, `gem`, `metal`, `stone`, `wood`, `gloss`, `felt`, `paper`, `glow`. Left out, it uses the pet's own `material` |
| `fluff` | How long fur is, 1.5 to 6. Fur grows outside the shape, so make the shape that much smaller |
| `depth` | Half its thickness, towards you |
| `blend` | 0 to 10: melts it into the shapes before it, like soft clay. Use it for a tapering head or shoulders |
| `turn` | Degrees, turned in the picture |
| `mirror` | `true` also draws it on the other side of `x = 32`. Draw the left one only; the right arm comes from `armLeft` by itself |
| `part` | `body`, `armLeft`, `feet`, `top`: how it moves |
| `pattern`, `color2`, `scale` | `stripes`, `bands` (clean rings, lower half only), `pleats` (fine lines), `spots`, `speckle` or `patch` in a second colour; `scale` is the size in units, 6 to 14 |

### Fields

| Field | Meaning |
| --- | --- |
| `hat` | Optional: where the Christmas hat sits, `{x,y,w}` |
| `name`, `trait`, `blurb` | Up to 24 characters; one word for its mood; one sentence of up to 120 characters |
| `style` | `"crafted"` |
| `material` | What it is mostly made of |
| `idle` | `breathe`, `float`, `bob`, `sway` or `hop` |
| `colors` | 2 to 12 names to `"#rrggbb"`. Names are letters and digits |
| `shapes` | 4 or more |
| `eyes` | `kind` is `cute`, or `glow` for a lit screen face; `color`; `left` and `right`, each `{x,y,w,h}` with `x`, `y` the centre and `w`, `h` the full size. For a sleepy look add `"lid":"sleepy"` and `lidColor`, the colour round the eye |
| `mouth` | `{x,y,w}` and `kind`: `smile`, `cat` (a muzzle), `open`, `oh` or `smirk`. Leave the mouth out for a beak or a mask |
| `cheeks` | `{x,y,color}`, the left one, with `color` as `"#rrggbb"`. Or leave it out |
| `tricks` | Exactly 2: `label` (menu text), `line` (what it says) and `effect`: `lightup`, `flash`, `jump`, `spin`, `shake`, `fly`, `sparks` or `toss` |
| `lines` | What it says: `hello`, `happy`, `sad`, `waiting`, `pat`, each a list of up to 5 short phrases |

Only if the person asks for pixel art: use `"style":"pixel"` with 4 to 60 flat shapes of type `ellipse`, `box` and
`polygon`, drawn in order (later ones on top), and no `z`, `depth`, `blend` or materials.

### The one to match: Ember

A drop of warm clay with a star. One idea, one material, a big low face. (The app tucks the star under its hat.)

```json
{
  "pet": {
    "name": "Ember", "trait": "Warm", "blurb": "The original. A warm ember that never goes out.",
    "style": "crafted", "material": "clay", "idle": "breathe",
    "colors": { "ink": "#2a1009", "orange": "#f4581a", "deep": "#c93a0b", "star": "#ffae3b" },
    "shapes": [
      { "type": "ellipse", "cx": 23, "cy": 56, "rx": 5.5, "ry": 3, "depth": 6, "z": 4, "color": "deep", "part": "feet", "mirror": true },
      { "type": "ellipse", "cx": 11.5, "cy": 44, "rx": 3.8, "ry": 5.6, "z": 4, "turn": -14, "blend": 2, "color": "orange", "part": "armLeft", "mirror": true },
      { "type": "ellipse", "cx": 32, "cy": 41, "rx": 21, "ry": 16.5, "depth": 17, "color": "orange" },
      { "type": "tube", "x1": 32, "y1": 38, "x2": 32, "y2": 25, "r1": 17, "r2": 9.5, "blend": 9, "color": "orange" },
      { "type": "polygon", "points": [[32, 2], [34, 9], [41, 11.5], [34, 14], [32, 21], [30, 14], [23, 11.5], [30, 9]], "z": 3, "depth": 2.4, "r": 1.2, "color": "star", "material": "glow", "part": "top" }
    ],
    "eyes": { "kind": "cute", "color": "ink", "left": { "x": 24.5, "y": 37, "w": 6.6, "h": 8.8 }, "right": { "x": 39.5, "y": 37, "w": 6.6, "h": 8.8 } },
    "mouth": { "x": 32, "y": 44.5, "w": 7, "kind": "smile" },
    "cheeks": { "x": 18.5, "y": 44, "color": "#ff6f7d" },
    "tricks": [{ "label": "Flare up", "line": "Whoosh!", "effect": "lightup" }, { "label": "Hop", "line": "Hup!", "effect": "jump" }],
    "lines": { "hello": ["Hello again."], "happy": ["Lovely!"], "sad": ["Let us try again."], "waiting": ["Your turn."], "pat": ["Cosy."] }
  }
}
```

### Before you answer, check
Is the face the biggest thing? Does the outline say what it is? Do arms and feet overlap the body by 2 units or more? Is every part on the
sheet? Are neighbouring colours clearly different? Is the top of the head clear for the hat? Fix it, then send the JSON only.
