/* Paired Hugging Face outputs plus the original thermal handprint from 3c24295. See data/sources/cases.json for sources and program lines. */
window.SITE = {
  // The benchmarks under the teaser. A row is a benchmark, the frozen model's score, the score with the
  // method, and the top of that benchmark's scale (100 for a percentage, 5 for a judge's 0 to 5).
  bench: {
    keys: ["MiniMax-H3", "with Code as Causality"],
    rows: [
      ["World Models’ Last Exam", 58.37, 70.54, 100],
      ["VBVR-Pro", 73.68, 85.77, 100],
      ["Sci-VBench", 3.393, 3.568, 5],
      ["VideoScience-Bench", 3.096, 3.177, 5],
      ["PhyCoVE (Real)", 12, 28, 100],
      ["RBench", 27.05, 29.9, 100],
    ],
  },
  // The teaser: three tasks, two cases each, and the same four steps for all six. A case names what its
  // first step shows (`input`). A world that takes keys plays its own film (`film`, under media/) and
  // shows the rules' step function instead of the Python one.
  hero: {
    stops: [["Input"], ["Track", "SAM 3"], ["Program", "coding agent"], ["Render", "frozen video model"]],
    sig: ["def edit_video(frames, ", "masks", "):"],
    agent: "edits pixels in Python",
    groups: [
      { id: "video", name: "Video generation and editing", cases: [
        { id: "H02", edit: true, name: "Change the yellow dress to navy",
          ask: "Change the yellow dress to navy. Keep all three presenters in view.",
          input: "your video",
          tags: ["Input video", "SAM 3 tracks the dress", "The program’s draft", "Rendered by the video model"],
          steps: [["Protect the hair and exposed skin.", "protected = erode(hair_roi, k3) | erode(skin, k3)"], ["Shade the navy fabric along its folds.", "fabric = light[...,None]*navy+sheen[...,None]*satin"], ["Change only the selected dress pixels.", "draft_roi[changed] = out[changed]"]] },
        { id: "N01", name: "Make a bicycle pedal itself",
          ask: "Make the pedals on a stationary bicycle turn on their own. Leave the saddle empty.",
          input: "the model’s first take",
          tags: ["A cyclist turns the pedals", "SAM 3 tracks the bicycle and the rider", "The program’s draft", "Rendered by the same model"],
          steps: [["Restore the wall behind the cyclist.", "wall=shade+np.clip(texture,-18,15)"], ["Bring the pedals up to speed.", "speed=math.tau*.80*z*z*(3-2*z)"], ["Keep the two pedals half a turn apart.", "near,far=O+vec,O-vec"]] }
      ] },
      { id: "world", name: "World modeling", cases: [
        { id: "S03", name: "Lift a warm hand from the desk",
          ask: "Show a thermal view of a hand resting on a desk, then lifting away.",
          input: "the model’s first take",
          tags: ["The hand leaves no heat trace", "SAM 3 tracks the hand", "The program’s draft", "Rendered by the same model"],
          steps: [["Calculate heat transferred by touch.", "flux = 0.46*conductance*pressure*(1.0-surface)"], ["Let heat spread into the tabletop.", "exchange = 0.32*(surface-subsurface)"], ["Show the warm print after the hand lifts.", "patch[changed] = warmed[changed]"]] },
        { id: "C03", edit: true, name: "Remove the ball resting on the table",
          ask: "Remove the orange ball sitting on the tabletop. Keep the ball that rolls down the ramp.",
          input: "your video",
          tags: ["Input video", "SAM 3 tracks both balls", "The program’s draft", "Rendered by the video model"],
          steps: [["Fill in the tabletop behind the ball.", "plate=p1*(1.-mix[...,None])+p0*mix[...,None]"], ["Move the remaining ball along the table.", "x+=vx*h"], ["Set its height above the surface.", "y=ground-height"]] }
      ] },
      { id: "action", name: "Action-conditioned world model", cases: [
        { id: "drive", keys: true, film: "world/drive-town/film.mp4", name: "Drive through a town",
          ask: "Gas, right turn, brake for the red light, left turn.",
          input: "a scene and keys", sig: ["function step(", "s", ", act) {"], agent: "writes the rules of the world",
          tags: ["The scene and the keys", "SAM 3 tracks the car", "The rules’ draft", "Painted by the video model"],
          steps: [["Gas pushes the car, the brake holds it back.", "car.v = Math.max(0, car.v + pull * DT);"], ["The car turns as far as its wheels point.", "car.h = wrap(car.h + car.v * clamp(want, -hold, hold) * DT);"], ["The light keeps its own time.", "s.light = since >= 0 && since % 20 < 12 ? \"green\" : \"red\";"]] },
        { id: "glide", keys: true, film: "world/glide-hills/film.mp4", name: "Glide through the rings",
          ask: "Roll right through the rings, then level out.",
          input: "a scene and keys", sig: ["function step(", "s", ", act) {"], agent: "writes the rules of the world",
          tags: ["The scene and the keys", "SAM 3 tracks the wing and the rings", "The rules’ draft", "Painted by the video model"],
          steps: [["Too slow, and the nose drops.", "if (wing.v < WING.stall) nose = Math.min(nose, -0.3);"], ["A banked wing turns, faster when it flies slower.", "wing.h = wrap(wing.h + G * Math.tan(wing.bank) / wing.v * DT);"], ["Warm air carries the wing up.", "const lift = off < 1 ? THERMAL.lift * (1 - off * off) : 0;"]] }
      ] }
    ]
  },

  // The page below the teaser has the same three parts. Each names its rows, by the `id` of a row in
  // `world` or of `acts`, in the order they are shown. A row that no part names is not on the page.
  parts: [
    { id: "video", title: ["Video generation", "and editing"], rows: ["portrait", "sim", "reasoning"] },
    { id: "world", title: ["World", "modeling"], rows: ["cause", "laws", "fluids", "waves", "microfluidics", "fields", "micro"] },
    { id: "action", title: ["Action-conditioned", "world model"], rows: ["actions", "manipulation"] }
  ],

  why: {
    id: "E02",
    cards: [
      { view: "track", title: "Objects become variables", text: "SAM 3 traces the chair. The program can now set its angle in every frame." },
      { view: "draft", title: "Rules become lines of code", text: "A half turn is π radians. This line finishes the turn that the video model stopped partway.", code: "final=render(math.pi)" },
      { view: "noise", title: "Only the edit is redrawn", text: "The noise shows where the draft changed. The frozen model repaints the chair and the robot’s arm, and leaves the rest of the room alone." }
    ]
  },

  world: [
    {
      id: "fluids", title: "Fluid mechanics",
      clips: [
        { id: "F09", chip: "Overflow", ask: "Keep pouring into a full glass",
          law: ["Grow the puddle as more liquid spills.", "target_area = total/8.5"],
          base: "The drink rises above the rim, but the tray stays dry.",
          ours: "The drink runs down the glass and spreads across the tray." },
        { id: "F06", edit: true, chip: "Plunge pool", ask: "Drop one boulder beside a waterfall",
          law: ["Spread the foam outward from the impact.", "radius=9+3.9*age/(1+.023*age)"],
          base: "After the first splash, the boulder falls into the pool again.",
          ours: "The boulder sinks on impact. One burst of spray fades into mist." },
        { id: "F11", edit: true, chip: "Pool splash", ask: "Make a bowling ball resurface in a pool",
          law: ["Double the density of the pool liquid.", "rho=2.*1000."],
          base: "The ball sinks to the bottom even in the denser liquid.",
          ours: "The ball dips below the surface, then bobs back up as ripples spread." },
        { id: "C08", edit: true, chip: "Buoyancy", ask: "Make the toy duck heavier",
          law: ["Increase the mass of the duck.", "mass=5.5*0.23"],
          base: "The heavier duck still floats above its shadow.",
          ours: "The duck sinks below the surface and settles underwater." },
        { id: "F07", edit: true, chip: "Water jet", ask: "Turn up the water over the apple",
          law: ["Widen the jet as the flow increases.", "radial_gain = math.sqrt(discharge/velocity_gain)"],
          base: "The stream stays thin and barely splashes as it hits the apple.",
          ours: "A wider jet hits the apple and sends droplets out to both sides." }
      ]
    },
    {
      id: "portrait", title: "Portrait editing",
      clips: [
        { id: "H08", edit: true, chip: "Background swap", ask: "Put the presenter in a digital command center",
          law: ["Keep the presenter’s motion in every frame.", "draft[t][keep]=frames[t][keep]"],
          base: "The animated displays fill the frame and the presenter disappears.",
          ours: "The presenter sweeps her hand to the left as the charts move behind her." },
        { id: "H02", edit: true, chip: "Wardrobe", ask: "Change the yellow dress to navy",
          law: ["Change only the selected dress pixels.", "draft_roi[changed] = out[changed]"],
          base: "The dress changes, but a close-up cuts both colleagues out of the shot.",
          ours: "The dress turns navy and all three presenters stay in view." },
        { id: "H03", edit: true, chip: "Selective focus", ask: "Remove one worker and blur the machinery",
          law: ["Blur the distant machinery.", "far = background_blur(11.0)"],
          base: "Both men disappear and the equipment stays in focus.",
          ours: "The speaker stays sharp. The man in white is gone and the machinery blurs." },
        { id: "H07", edit: true, chip: "Sunglasses", ask: "Add black cat-eye sunglasses",
          law: ["Follow the tilt and position of her head.", "tx,ty,angle,scale = motion[t]"],
          base: "The camera cuts to a close-up that crops out her hair and blazer.",
          ours: "The glasses follow her eyes. Her hair and white blazer stay in view." },
        { id: "H05", edit: true, chip: "Framing", ask: "Move the man to the right",
          law: ["Smooth the target position over time.", "target = gaussian_filter1d(target, 1.2, mode='nearest')"],
          base: "The colors fade, but the man stays near the middle of the shot.",
          ours: "The man moves to the right, leaving the hills visible on the left." }
      ]
    },
    {
      id: "laws", title: "Physical laws",
      clips: [
        { id: "S03", chip: "Heat conduction", ask: "Lift a warm hand from the desk",
          law: ["Let heat spread into the tabletop.", "exchange = 0.32*(surface-subsurface)"],
          base: "The hand leaves no heat trace.",
          ours: "A warm handprint remains on the desk." },
        { id: "L03", chip: "Free fall", ask: "Release two balls at the same height",
          law: ["Use one height for both balls.", "y=vertical(float(t))"],
          base: "The ball pushed off the table lags behind the one dropped straight down.",
          ours: "Both balls fall at the same rate and reach the floor together." },
        { id: "L05", chip: "Springs", ask: "Connect two springs end to end",
          law: ["Split the available length between springs.", "length=(end-start-(n-1)*middle)/n"],
          base: "The two springs pull apart and a second weight appears on the right.",
          ours: "The two springs stretch in a single chain with one weight at the bottom." },
        { id: "L06", chip: "Conductivity", ask: "Compare pure water and salt water",
          law: ["Keep the bulb beside pure water dark.", "put(t,x0,y0,unlit,a,0.24)"],
          base: "The left bulb glows even though pure water barely conducts.",
          ours: "Only the salt water conducts enough current to light its bulb." },
        { id: "L02", chip: "Static charge", ask: "Bring a charged comb near running water",
          law: ["Bend the stream toward the comb.", "target[t] = base+dx"],
          base: "As the comb approaches from the right, the water bends left, away from it.",
          ours: "The charged comb pulls the stream toward its teeth." }
      ]
    },
    {
      id: "cause", title: "Causality",
      clips: [
        { id: "C03", edit: true, chip: "Extra ball", ask: "Remove the ball resting on the table",
          law: ["Move the remaining ball along the table.", "x+=vx*h"],
          base: "A second orange ball appears just as the first one leaves the ramp.",
          ours: "Only the ball from the ramp crosses the table." },
        { id: "C11", edit: true, chip: "Slippery towel", ask: "Make the towel slip off the cabinet door",
          law: ["Reduce friction to one percent.", "mu = .48*.01"],
          base: "The towel stays draped over the door as it closes.",
          ours: "The towel slips free and folds into a pile on the floor." },
        { id: "C01", edit: true, chip: "Fridge door", ask: "Remove the rolling basketball",
          law: ["Restore the open door and clear floor.", "blended = original + a * (plate - original)"],
          base: "The door still swings inward after the ball disappears.",
          ours: "With nothing to hit it, the door stays at its original angle." },
        { id: "C12", edit: true, chip: "Heavy keys", ask: "Make the hanging keys five times heavier",
          law: ["Multiply the mass of the keys by five.", "mass = 5."],
          base: "The keys keep swinging at the same height above the table.",
          ours: "The strap stretches until the keys brush the tabletop." },
        { id: "C02", edit: true, chip: "Falling bottle", ask: "Remove the falling red-capped bottle",
          law: ["Restore the edges of the upright objects.", "draft[t][edge] = still[edge]"],
          base: "The red-capped bottle still strikes the cup and knocks it over.",
          ours: "The falling bottle is gone and the cup stays upright." }
      ]
    },
    {
      id: "waves", title: "Waves and light",
      clips: [
        { id: "W01", chip: "Flame peaks", ask: "Hold two flame peaks in place",
          law: ["Set the wave at each gas jet.", "mode = np.sin(2*np.pi*coord/wavelength)"],
          base: "The wave slides along the tube, lifting the flames in the middle.",
          ours: "The middle flames stay short between two fixed peaks." },
        { id: "W02", chip: "Polarization", ask: "Turn a polarizer over a white screen",
          law: ["Calculate how much light gets through.", "transmission = .009+.991*np.cos(angle[t])**2"],
          base: "The covered part of the screen stays white as the sheet turns.",
          ours: "The covered area darkens while the exposed corners stay bright." },
        { id: "W03", chip: "Negative refraction", ask: "Bend a beam in a negative-index slab",
          law: ["Reverse the sign of the refraction angle.", "theta = math.asin(-math.sin(incidence)/1.90)"],
          base: "The beam keeps heading down inside the slab and stops at the edge.",
          ours: "The beam angles up inside the slab and exits on a downward path." },
        { id: "W04", chip: "Refraction", ask: "Dip a clear rod into oil",
          law: ["Blend the lower end into the surrounding oil.", "mixed = src + coverage[..., None] * (target - src)"],
          base: "The rod keeps a thick, dark outline below the oil surface.",
          ours: "The submerged end nearly disappears. The top stays visible." },
        { id: "W06", chip: "Sound waves", ask: "Raise the pitch at a fixed amplitude",
          law: ["Draw every peak at the same height.", "ys = cy-amplitude*np.cos(phase)"],
          base: "The peaks grow so tall that they almost touch the top of the screen.",
          ours: "The peaks move closer together and stay at their original height." }
      ]
    },
    {
      id: "microfluidics", title: "Microfluidics and diffusion",
      clips: [
        { id: "D01", chip: "Capillary rise", ask: "Compare capillary rise in water and oil",
          law: ["Advance the capillary front under Washburn’s law.", "h = np.sqrt(h*h+K*dt*max(0.,1.-h/limit))"],
          base: "Both paper strips barely wick, then turn dry white again.",
          ours: "Blue water climbs near the top while viscous oil rises more slowly." },
        { id: "D02", chip: "Leidenfrost", ask: "Drop water onto a 250 °C pan",
          law: ["Drive the bead smoothly across the vapor film.", "ax = 42.-.55*(x-620.)-.24*vx+24.*math.sin(3.7*s+.3)"],
          base: "The drop flattens into a wetting puddle stuck at the center.",
          ours: "The drop beads into a glossy sphere and glides across the pan." },
        { id: "D03", chip: "Dye diffusion", ask: "Pour oil and food coloring into water",
          law: ["Compute dye absorption along each vertical strand.", "amount=1-np.exp(-1.32*density-0.91*fine-0.72*diffuse)"],
          base: "A huge solid blue orb hangs below the oil amid a muddy haze.",
          ours: "Tiny dye droplets pierce the oil and trail vertical diffusion strands." },
        { id: "D04", chip: "Iodine vapor", ask: "Add water to aluminum and iodine powder",
          law: ["Advect and diffuse violet iodine gas upward.", "vapor=sat(blur(vapor,1.8)*.982+.19*emission)"],
          base: "The wetted powder stays inert with no reaction or vapor.",
          ours: "A violet iodine gas plume rises and diffuses upward from the dish." },
        { id: "D05", chip: "Dense CO₂", ask: "Pour carbon dioxide gas over lit candles",
          law: ["Shrink each flame to zero as dense CO₂ arrives.", "size = (.72,.36,.105,0.)[min(age,3)]"],
          base: "All three candle flames stay bright beneath the tilted jar.",
          ours: "Invisible carbon dioxide pours down and snuffs out all three flames." }
      ]
    },
    {
      id: "fields", title: "Fields and micro-optics",
      clips: [
        { id: "B01", chip: "Induction", ask: "Move a bar magnet through a copper coil",
          law: ["Induce voltage from the rate of magnetic flux change.", "emf=gaussian_filter1d(np.gradient(flux)*24.,1.1)"],
          base: "The needle sticks when still and stays at zero on the second pass.",
          ours: "The needle swings right going in, left coming out, and zeroes when still." },
        { id: "B02", chip: "Magnetic poles", ask: "Flip a bar magnet near a magnetometer",
          law: ["Compute magnetic torque from the flipped field.", "torque = -gain*b*math.cos(displacement)"],
          base: "The pointer deflects left both before and after the magnet flips.",
          ours: "The pointer swings left, resets, then deflects right for the flipped pole." },
        { id: "B03", chip: "Thin film", ask: "Illuminate a draining soap film with white light",
          law: ["Find optical phase delay across the soap film.", "phase = 4.*np.pi*n*cos_inside*thickness/wavelength"],
          base: "The soap film stays pale gray-cyan with almost no color bands.",
          ours: "Rainbow interference fringes shift downward as the film thins at the top." },
        { id: "B04", chip: "Tyndall scattering", ask: "Shine a laser through milky water",
          law: ["Attenuate the beam along its scattering path.", "transmission=np.exp(-.00265*path)"],
          base: "Inside the beaker only a faint, blurry pink haze appears.",
          ours: "Colloidal particles scatter a crisp red beam across the liquid." },
        { id: "B05", chip: "Index gradient", ask: "Send a laser through layered sugar water",
          law: ["Bend the ray toward higher refractive index.", "acceleration = (1.+p*p)*dn/n"],
          base: "The green laser travels straight across the tank without bending.",
          ours: "The beam curves smoothly downward through the sugar-water gradient." }
      ]
    },
    {
      id: "micro", title: "Molecules and reactions",
      clips: [
        { id: "M02", chip: "Acetylene", ask: "Join two carbon atoms in acetylene",
          law: ["Bring the carbon atoms together.", "separation=mix(420.,260.,approach)"],
          base: "One isolated set of orbitals spins in place. No molecule forms.",
          ours: "The orbitals join around two carbon atoms, with a hydrogen at each end." },
        { id: "M01", chip: "Methane", ask: "Build a methane molecule",
          law: ["Fold the flat bonds into a tetrahedron.", "dirs = planar*(1.0-fold)+tetra*fold"],
          base: "The outer atoms turn into nitrogen, labeled N, and acquire extra bonds.",
          ours: "Four hydrogens, labeled H, each bond to the same carbon." },
        { id: "M03", chip: "Color change", ask: "Shake a yellow indicator solution",
          law: ["Estimate oxygen uptake from shaking.", "oxygen += .19*(float(drive[t])-oxygen)"],
          base: "The liquid sloshes up the glass and stays yellow.",
          ours: "As shaking mixes in oxygen, the liquid turns red." },
        { id: "L04", chip: "Buoyancy", ask: "Follow sodium on water",
          law: ["Let it dip briefly when it lands.", "dip=scale*80*(1-math.exp(-age/.85))*math.exp(-age/3.2)"],
          base: "The metal sinks almost to the bottom of the beaker.",
          ours: "The lighter metal floats and shrinks at the surface." },
        { id: "M06", chip: "Vitamin A", ask: "Test fish liver oil for vitamin A",
          law: ["Deepen the blue as the reaction progresses.", "blue = b+(base_blue-b)*(1.-np.exp(-4.*strength))"],
          base: "The liquid stays yellow after the reagent goes in.",
          ours: "The reaction turns the liquid deep blue as the two solutions mix." }
      ]
    },
    {
      id: "reasoning", title: "Visual reasoning",
      clips: [
        { id: "V01", chip: "Three circles", ask: "Color only the three-way overlap",
          law: ["Find points inside all three circles.", "triple_distance = np.minimum(np.minimum(da, db), dc)"],
          base: "Red spills into two regions that each belong to only two circles.",
          ours: "Only the small patch shared by all three circles turns red." },
        { id: "V02", chip: "Maze", ask: "Trace one path through the maze",
          law: ["Remember how we reached each open cell.", "parent[v] = u"],
          base: "The line branches and cuts through a black wall below the start.",
          ours: "One continuous path goes around the wall and reaches the flag." },
        { id: "V04", chip: "Shape matching", ask: "Move each shape onto its outline",
          law: ["Slide the shape toward its outline.", "px = cx+(tx-cx)*travel"],
          base: "The outlines turn while all five shapes stay on the left.",
          ours: "The shapes turn and slide into the five fixed outlines." },
        { id: "V06", chip: "Algebra", ask: "Solve the quartic equation step by step",
          law: ["Write each step progressively from left to right.", "edge=left+(right-left)*f"],
          base: "The substitution turns into (y − 3)(y − 1)(y − 9)(x − 6) = 7 and stops.",
          ours: "Every line writes out cleanly to the three roots x = −6, −6 ± √10." },
        { id: "V07", chip: "Geometry", ask: "Find the radius of the inscribed circle",
          law: ["Divide the Heron area by the semiperimeter 13.5.", "fraction(im,611,432,'A','13.5',76,ink,0.72)"],
          base: "The marker writes a garbled formula equal to 34.106 and never finds r.",
          ours: "The proof sets 13.5r equal to the area and solves for r ≈ 2.533 units." }
      ]
    },
    {
      id: "manipulation", title: "Embodied manipulation",
      clips: [
        { id: "E12", chip: "Unstable tower", ask: "Release the blue block on the overhang",
          law: ["Apply gravity to the blocks.", "space.gravity=(0.,-24800.)"],
          base: "The stack stays upright even with the weight past the red support.",
          ours: "The yellow and blue blocks topple together. The red block stays upright." },
        { id: "E02", chip: "Half turn", ask: "Turn the chair 180 degrees",
          law: ["Finish the turn at 180 degrees.", "final=render(math.pi)"],
          base: "The robot stops partway through the turn, with the seat facing the camera.",
          ours: "The chair turns through 180 degrees and faces the robot." },
        { id: "E07", chip: "Dual grippers", ask: "Roll dough with two grippers",
          law: ["Measure the span of the rolling pin.", "length=np.hypot(r-l,d-b)"],
          base: "A T-shaped roller turns into a straight pin during the handoff.",
          ours: "The straight pin keeps its shape as both grippers roll the dough." }
      ]
    },
    {
      id: "sim", title: "Anti-physics",
      clips: [
        { id: "N01", chip: "Bicycle", ask: "Make a bicycle pedal itself",
          law: ["Keep the two pedals half a turn apart.", "near,far=O+vec,O-vec"],
          base: "A cyclist appears and pumps the pedals.",
          ours: "The pedals turn in opposite positions with nobody on the bike." },
        { id: "N03", chip: "Bookshelf", ask: "Fill the shelf with copies of one book",
          law: ["Space the books one spine apart.", "positions = [start+j*pitch for j in range(n+1)]"],
          base: "One book tips over and its pages fan out across the shelf.",
          ours: "A row of identical books grows one copy at a time." },
        { id: "N06", chip: "Self-repair", ask: "Make a split apple whole again",
          law: ["Read the split in reverse.", "s = T - 1 - t"],
          base: "The apple splits open and the pale core stays exposed.",
          ours: "The two halves fuse into a whole apple with unbroken red skin." },
        { id: "N07", chip: "Reverse gravity", ask: "Make wine flow back up",
          law: ["Curve the stream back toward the rim.", "yy = lip+dep*(2.*q-q*q)"],
          base: "The wine collects at the bottom and the glass fills up.",
          ours: "The stream turns upward and escapes over the rim." },
        { id: "N08", chip: "Solid matter", ask: "Drop a glass through a solid table",
          law: ["Continue the fall through the tabletop.", "y = y0+v0*dt+0.5*gravity*dt*dt"],
          base: "The glass wobbles and settles on top of the table.",
          ours: "The glass falls below the tabletop without leaving a hole." }
      ]
    }
  ],

  // Worlds that take keys. A few rules keep the state (world/scenes/<id>.rules.js, where each `law` line is
  // copied from) and the video model paints the frames they drew: media/world/<id>-<style>/.
  acts: {
    id: "actions", title: "Action control",
    clips: [
      { id: "drive", style: "town", bytes: 11122, chip: "Drive", ask: "Gas, right turn, brake for the red light, left turn",
        law: ["Gas pushes the car. The brake and the air hold it back.", "car.v = Math.max(0, car.v + pull * DT);"],
        draft: "The rules hold the car’s speed, its heading and the light.",
        ours: "The car takes both corners and waits at the red light." },
      { id: "glide", style: "hills", bytes: 7901, chip: "Glide", ask: "Roll right through the rings, then level out",
        law: ["A banked wing turns, faster when it flies slower.", "wing.h = wrap(wing.h + G * Math.tan(wing.bank) / wing.v * DT);"],
        draft: "The rules trade height for speed and turn the banked wing.",
        ours: "The glider banks through the same rings over sunlit hills." },
      { id: "push", style: "field", bytes: 12434, chip: "Push", ask: "Walk up, push the block right, walk round, push it back",
        law: ["Leaning on the block slows the pusher down.", "const top = leaning ? HERO.push : cmd.run ? HERO.run : HERO.walk;"],
        draft: "The rules slide and turn the block under each push.",
        ours: "A person leans on a concrete block and it moves the same way." },
      { id: "slice", style: "orchard", bytes: 11387, chip: "Slice", ask: "Swipe through each throw, let two fall whole",
        law: ["A fast stroke through a fruit parts it in two.", "act.down && was.down && len / DT >= BLADE.least"],
        draft: "The rules throw each fruit and part it under the stroke.",
        ours: "The same fruit fall open at the same moment, in a real orchard." },
      { id: "ski", style: "alps", bytes: 6691, chip: "Ski", ask: "Tuck down the slope, carve round two gates, plough to a stop",
        law: ["Skis on their edges carve a turn, tighter when slower.", "ski.h = clamp(ski.h + G * Math.tan(ski.edge) / Math.max(ski.v, SKI.least) * DT, -1.2, 1.2);"],
        draft: "The rules hold the skis’ edges, the slope’s pull and the gates.",
        ours: "The skier carves round the same gates on a real mountain." },
      { id: "strike", style: "storm", bytes: 10180, chip: "Strike", ask: "Sidestep, strike twice, back away, walk up to the pit",
        law: ["A blow that lands knocks the creature back, harder each time.", "foe.slide = FOE.knock + FOE.more * (foe.hits - 1);"],
        draft: "The rules hold the blows, the fuse and the pit it leaves.",
        ours: "The creature is knocked back twice, then bursts and leaves a crater." }
    ]
  },

  films: [
    ["F09", "Keep pouring into a full glass"],
    ["F06", "Drop one boulder beside a waterfall"],
    ["F11", "Make a bowling ball resurface in a pool"],
    ["C08", "Make the toy duck heavier"],
    ["F07", "Turn up the water over the apple"],
    ["H08", "Put the presenter in a digital command center"],
    ["H02", "Change the yellow dress to navy"],
    ["H03", "Remove one worker and blur the machinery"],
    ["H07", "Add black cat-eye sunglasses"],
    ["H05", "Move the man to the right"],
    ["S03", "Lift a warm hand from the desk"],
    ["L03", "Release two balls at the same height"],
    ["L05", "Connect two springs end to end"],
    ["L06", "Compare pure water and salt water"],
    ["L02", "Bring a charged comb near running water"],
    ["C03", "Remove the ball resting on the table"],
    ["C11", "Make the towel slip off the cabinet door"],
    ["C01", "Remove the rolling basketball"],
    ["C12", "Make the hanging keys five times heavier"],
    ["C02", "Remove the falling red-capped bottle"],
    ["W01", "Hold two flame peaks in place"],
    ["W02", "Turn a polarizer over a white screen"],
    ["W03", "Bend a beam in a negative-index slab"],
    ["W04", "Dip a clear rod into oil"],
    ["W06", "Raise the pitch at a fixed amplitude"],
    ["D01", "Compare capillary rise in water and oil"],
    ["D02", "Drop water onto a 250 °C pan"],
    ["D03", "Pour oil and food coloring into water"],
    ["D04", "Add water to aluminum and iodine powder"],
    ["D05", "Pour carbon dioxide gas over lit candles"],
    ["B01", "Move a bar magnet through a copper coil"],
    ["B02", "Flip a bar magnet near a magnetometer"],
    ["B03", "Illuminate a draining soap film with white light"],
    ["B04", "Shine a laser through milky water"],
    ["B05", "Send a laser through layered sugar water"],
    ["M02", "Join two carbon atoms in acetylene"],
    ["M01", "Build a methane molecule"],
    ["M03", "Shake a yellow indicator solution"],
    ["L04", "Follow sodium on water"],
    ["M06", "Test fish liver oil for vitamin A"],
    ["V01", "Color only the three-way overlap"],
    ["V02", "Trace one path through the maze"],
    ["V04", "Move each shape onto its outline"],
    ["V06", "Solve the quartic equation step by step"],
    ["V07", "Find the radius of the inscribed circle"],
    ["E12", "Release the blue block on the overhang"],
    ["E02", "Turn the chair 180 degrees"],
    ["E07", "Roll dough with two grippers"],
    ["N01", "Make a bicycle pedal itself"],
    ["N03", "Fill the shelf with copies of one book"],
    ["N06", "Make a split apple whole again"],
    ["N07", "Make wine flow back up"],
    ["N08", "Drop a glass through a solid table"]
  ]
};
