/* Paired Hugging Face outputs plus the original thermal handprint from 3c24295. See data/sources/cases.json for sources and program lines. */
window.SITE = {
  // The benchmarks the method figure ends in. A row is a benchmark (with core causal/physics/completion metric),
  // the frozen model's score, the score with the method, the top of the scale, and an optional unit suffix.
  bench: {
    keys: ["MiniMax-H3", "with Code as Causality"],
    rows: [
      ["World Models’ Last Exam", 58.37, 70.54, 100],
      ["VBVR-Pro", 73.68, 85.77, 100],
      ["PCVE-RigidBench (PES)", -0.0967, 0.8153, 1],
      ["PhyCoVE (Full, PSNR)", 9.78, 31.62, 40, " dB"],
      ["PhyCoVE (Real)", 12, 28, 100],
      ["Sci-VBench (SCC)", 2.702, 3.156, 5],
      ["RBench (Task Comp.)", 41.5, 51.5, 100],
      ["CoW-Bench", 81.43, 87.14, 100],
      ["VideoScience (Phenom.)", 2.475, 2.644, 4],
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
    { id: "video", title: ["Video generation", "and editing"], rows: ["editing", "sim", "reasoning"] },
    { id: "world", title: ["World", "modeling"], rows: ["dynamics", "solids", "fluids", "thermal", "waves", "optics", "fields", "chemistry"] },
    { id: "action", title: ["Action-conditioned", "world model"], rows: ["actions", "manipulation"] }
  ],

  // The method as one figure. A round runs through five steps, each with one frame of the same case. The agent's
  // check may ask for one more round, and no more. `code` is the line of the recorded program the figure shows,
  // and `back` ends the loop's name where the figure is one column and cannot draw the way back.
  method: {
    id: "E02", ask: "Turn the chair 180 degrees",
    lede: "One round of edits on a frozen video model. Two at most.",
    code: "final=render(math.pi)",
    steps: [
      { view: "first", name: "First pass", by: "frozen video model",
        text: "The model draws the room well and stops the turn partway. An edit starts from the input video instead." },
      { view: "track", name: "Segment", by: "SAM 3",
        text: "The agent names what it sees, and SAM 3 tracks each object through every frame. Objects become variables." },
      { view: "draft", name: "Code", by: "coding agent",
        text: "One Python function moves the pixels: a half turn is π radians. Rules become lines of code." },
      { view: "noise", name: "Repaint", by: "frozen video model",
        text: "Noise goes only where the draft differs from the input. The model repaints there and leaves the rest of the room alone." },
      { view: "check", name: "Check", by: "coding agent",
        text: "The agent compares input, draft and result. It accepts, or asks once for a new program or a different repaint." }
    ],
    triplet: ["input", "draft", "result"],
    verdicts: ["Accept", "One more round"],
    loop: "Round 2, at most once", back: ", starting again at Code",
    gains: "Consistent gains across nine benchmarks",
    scale: "Each track runs from zero to the top of its metric’s scale, with PSNR drawn out of 40 dB. A tick marks zero where a score falls below it."
  },

  // Each comparison belongs to one row, chosen by the main task or phenomenon.
  // Clip IDs are permanent media keys, independent of the row in which they appear.
  world: [
    {
      id: "editing", title: "Scene editing",
      clips: [
        { id: "H09", edit: true, chip: "Object removal", ask: "Remove the dog and leave the red blanket still",
          baselineNote: "Original editing prompt",
          law: ["Sample the exposed red fleece.", "fleece = texture(5,258,131,472,37,1.0)"],
          base: "The dog stays on the sofa and keeps scratching the blanket.",
          ours: "The dog disappears. The red blanket lies still across the seat." },
        { id: "H02", edit: true, chip: "Wardrobe", ask: "Change the yellow dress to navy",
          baselineNote: "Original editing prompt",
          law: ["Change only the selected dress pixels.", "draft_roi[changed] = out[changed]"],
          base: "The dress changes, but a close-up cuts both colleagues out of the shot.",
          ours: "The dress turns navy and all three presenters stay in view." },
        { id: "H03", edit: true, chip: "Selective focus", ask: "Remove one worker and blur the machinery",
          baselineNote: "Video editing",
          guidedNote: "Pixel-editing program",
          law: ["Blur the distant machinery.", "far = background_blur(11.0)"],
          base: "Both men disappear and the equipment stays in focus.",
          ours: "The speaker stays sharp. The man in white is gone and the machinery blurs." },
        { id: "H08", edit: true, chip: "Background swap", ask: "Put the presenter in a digital command center",
          baselineNote: "Original editing prompt",
          law: ["Keep the presenter’s motion in every frame.", "draft[t][keep]=frames[t][keep]"],
          base: "The animated displays fill the frame and the presenter disappears.",
          ours: "The presenter sweeps her hand to the left as the charts move behind her." },
        { id: "H07", edit: true, chip: "Sunglasses", ask: "Add black cat-eye sunglasses",
          baselineNote: "Original editing prompt",
          law: ["Follow the tilt and position of her head.", "tx,ty,angle,scale = motion[t]"],
          base: "The camera cuts to a close-up that crops out her hair and blazer.",
          ours: "The glasses follow her eyes. Her hair and white blazer stay in view." }
      ]
    },
    {
      id: "sim", title: "Impossible events",
      clips: [
        { id: "N01", chip: "Bicycle", ask: "Make a bicycle pedal itself",
          baselineNote: "Text to video",
          law: ["Keep the two pedals half a turn apart.", "near,far=O+vec,O-vec"],
          base: "A cyclist appears and pumps the pedals.",
          ours: "The pedals turn in opposite positions with nobody on the bike." },
        { id: "N07", chip: "Reverse gravity", ask: "Make wine flow back up",
          baselineNote: "Text to video",
          law: ["Curve the stream back toward the rim.", "yy = lip+dep*(2.*q-q*q)"],
          base: "The wine collects at the bottom and the glass fills up.",
          ours: "The stream turns upward and escapes over the rim." },
        { id: "N03", chip: "Bookshelf", ask: "Fill the shelf with copies of one book",
          baselineNote: "Text to video",
          law: ["Space the books one spine apart.", "positions = [start+j*pitch for j in range(n+1)]"],
          base: "One book tips over and its pages fan out across the shelf.",
          ours: "A row of identical books grows one copy at a time." },
        { id: "N06", chip: "Self-repair", ask: "Make a split apple whole again",
          baselineNote: "Text to video",
          law: ["Read the split in reverse.", "s = T - 1 - t"],
          base: "The apple splits open and the pale core stays exposed.",
          ours: "The two halves fuse into a whole apple with unbroken red skin." },
        { id: "N08", chip: "Solid matter", ask: "Drop a glass through a solid table",
          baselineNote: "Text to video",
          law: ["Continue the fall through the tabletop.", "y = y0+v0*dt+0.5*gravity*dt*dt"],
          base: "The glass wobbles and settles on top of the table.",
          ours: "The glass falls below the tabletop without leaving a hole." }
      ]
    },
    {
      id: "reasoning", title: "Mathematics and algorithms",
      clips: [
        { id: "V01", chip: "Set intersection", ask: "Color only the three-way overlap",
          law: ["Find points inside all three circles.", "triple_distance = np.minimum(np.minimum(da, db), dc)"],
          base: "Red spills into two regions that each belong to only two circles.",
          ours: "Only the small patch shared by all three circles turns red." },
        { id: "V08", chip: "Tree traversal", ask: "Visit the tree level by level and record each number",
          law: ["Give each number its own position.", "x = round((312+120*i)*sx)-gw//2"],
          base: "The list repeats 2 and 6, then turns into a row of dots.",
          ours: "The list records each node once, in order from 1 to 7." },
        { id: "V02", chip: "Pathfinding", ask: "Trace one path through the maze",
          law: ["Remember how we reached each open cell.", "parent[v] = u"],
          base: "The line branches and cuts through a black wall below the start.",
          ours: "One continuous path goes around the wall and reaches the flag." },
        { id: "V04", chip: "Shape matching", ask: "Move each shape onto its outline",
          law: ["Slide the shape toward its outline.", "px = cx+(tx-cx)*travel"],
          base: "The outlines turn while all five shapes stay on the left.",
          ours: "The shapes turn and slide into the five fixed outlines." },
        { id: "V06", chip: "Algebra", ask: "Solve the quartic equation step by step",
          baselineNote: "Image to video",
          law: ["Write each step progressively from left to right.", "edge=left+(right-left)*f"],
          base: "The substitution turns into (y − 3)(y − 1)(y − 9)(x − 6) = 7 and stops.",
          ours: "Every line writes out cleanly to the three roots x = −6, −6 ± √10." },
        { id: "V07", chip: "Geometry", ask: "Find the radius of the inscribed circle",
          baselineNote: "Image to video",
          law: ["Divide the Heron area by the semiperimeter 13.5.", "fraction(im,611,432,'A','13.5',76,ink,0.72)"],
          base: "The marker writes a garbled formula equal to 34.106 and never finds r.",
          ours: "The proof sets 13.5r equal to the area and solves for r ≈ 2.533 units." }
      ]
    },
    {
      id: "dynamics", title: "Dynamics",
      clips: [
        { id: "C13", chip: "Dominoes", ask: "Hit the first domino with the rotating stick",
          baselineNote: "Image to video",
          law: ["Push the first domino to the left.", "b.apply_force_at_world_point((-force,0.),point)"],
          base: "The platform slides behind the row. All six dominoes stay upright.",
          ours: "The purple domino tips first. The other five fall in order, ending with yellow." },
        { id: "C14", chip: "Launch angle", ask: "Fire three shots at the same speed from different angles",
          baselineNote: "Image to video",
          law: ["Split the same speed into two components.", "vx=speed*math.cos(a); vy=-speed*math.sin(a)"],
          base: "The arcs reach nearly the same height.",
          ours: "The steepest shot goes highest. The middle angle sends the ball farthest." },
        { id: "C03", edit: true, chip: "Ramp motion", ask: "Remove the ball resting on the table",
          law: ["Move the remaining ball along the table.", "x+=vx*h"],
          base: "A second orange ball appears just as the first one leaves the ramp.",
          ours: "Only the ball from the ramp crosses the table." },
        { id: "L03", chip: "Free fall", ask: "Release two balls at the same height",
          law: ["Use one height for both balls.", "y=vertical(float(t))"],
          base: "The ball pushed off the table lags behind the one dropped straight down.",
          ours: "Both balls reach the floor at nearly the same time." },
        { id: "C02", edit: true, chip: "Bottle impact", ask: "Remove the falling red-capped bottle",
          law: ["Restore the edges of the upright objects.", "draft[t][edge] = still[edge]"],
          base: "The red-capped bottle still strikes the cup and knocks it over.",
          ours: "The falling bottle is gone and the cup stays upright." }
      ]
    },
    {
      id: "solids", title: "Statics and elasticity",
      clips: [
        { id: "E12", chip: "Stability", ask: "Release the blue block on the overhang",
          baselineNote: "Image to video",
          law: ["Apply gravity to the blocks.", "space.gravity=(0.,-24800.)"],
          base: "The stack stays upright even with the weight past the red support.",
          ours: "The yellow and blue blocks topple together. The red block stays upright." },
        { id: "L05", chip: "Springs in series", ask: "Connect two springs end to end",
          law: ["Split the available length between springs.", "length=(end-start-(n-1)*middle)/n"],
          base: "The two springs pull apart and a second weight appears on the right.",
          ours: "The two springs stretch in a single chain with one weight at the bottom." },
        { id: "C11", edit: true, chip: "Sliding friction", ask: "Make the towel slip off the cabinet door",
          baselineNote: "Original editing prompt",
          law: ["Reduce friction to one percent.", "mu = .48*.01"],
          base: "The towel stays draped over the door as it closes.",
          ours: "The towel slips free and folds into a pile on the floor." }
      ]
    },
    {
      id: "fluids", title: "Fluid mechanics",
      clips: [
        { id: "F12", chip: "Water and sand", ask: "Open the water and sand funnels together",
          law: ["Update both levels as the funnels drain.", "hw=float(wh(s)); vs=max(0.,V0-Qs*s)"],
          base: "Water and sand pour out, yet both funnels stay nearly full.",
          ours: "The water runs out first. The sand keeps flowing as the pile grows." },
        { id: "F13", chip: "Connected tubes", ask: "Let the oil settle in four connected tubes",
          law: ["Average the four starting heights.", "equilibrium = float(initial.mean())"],
          base: "Three levels rise while the first barely drops. All four end above 50 cm on the original scale.",
          ours: "The high column feeds the lower ones. All four settle near 31.5 cm." },
        { id: "F09", chip: "Overflow", ask: "Keep pouring into a full glass",
          baselineNote: "Image to video",
          law: ["Grow the puddle as more liquid spills.", "target_area = total/8.5"],
          base: "The drink rises above the rim, but the tray stays dry.",
          ours: "The drink runs down the glass and spreads across the tray." },
        { id: "D01", chip: "Capillary rise", ask: "Compare capillary rise in water and oil",
          law: ["Advance the capillary front under Washburn’s law.", "h = np.sqrt(h*h+K*dt*max(0.,1.-h/limit))"],
          base: "Both paper strips barely wick, then turn dry white again.",
          ours: "Blue water climbs near the top while viscous oil rises more slowly." },
        { id: "D03", chip: "Dye mixing", ask: "Pour oil and food coloring into water",
          law: ["Compute dye absorption along each vertical strand.", "amount=1-np.exp(-1.32*density-0.91*fine-0.72*diffuse)"],
          base: "A single large blue blob hangs beneath the oil.",
          ours: "Small droplets pass through the oil and leave blue streaks in the water." }
      ]
    },
    {
      id: "thermal", title: "Thermal physics",
      clips: [
        { id: "T01", chip: "Match in water", ask: "Lower a lit match into a glass of water",
          baselineNote: "Image to video",
          law: ["Fade the flame on contact.", "extinguish=float(smooth((t-contact+1)/2.))"],
          base: "The flame grows brighter as the match sinks deeper into the water.",
          ours: "The flame goes out as the tip enters the water and stays out." },
        { id: "S03", chip: "Heat conduction", ask: "Lift a warm hand from the desk",
          baselineNote: "Text to video",
          law: ["Let heat spread into the tabletop.", "exchange = 0.32*(surface-subsurface)"],
          base: "The hand leaves no heat trace.",
          ours: "A warm handprint remains on the desk." },
        { id: "D02", chip: "Film boiling", ask: "Drop water onto a 250 °C pan",
          law: ["Drive the bead smoothly across the vapor film.", "ax = 42.-.55*(x-620.)-.24*vx+24.*math.sin(3.7*s+.3)"],
          base: "The drop stays near the center of the pan.",
          ours: "The drop beads up and glides across the hot surface." }
      ]
    },
    {
      id: "waves", title: "Mechanical waves",
      clips: [
        { id: "W07", chip: "Vibrating plate", ask: "Increase the vibration frequency of a plate covered in salt",
          law: ["Move grains toward the nodal lines.", "drift = -np.sign(f)[:,None]*gunit"],
          base: "The grains form a broken ring near the edges of the plate.",
          ours: "The grains trace a symmetric pattern across the plate." },
        { id: "W01", chip: "Standing waves", ask: "Hold two flame peaks in place",
          law: ["Set the wave at each gas jet.", "mode = np.sin(2*np.pi*coord/wavelength)"],
          base: "The wave slides along the tube, lifting the flames in the middle.",
          ours: "The middle flames stay short between two fixed peaks." },
        { id: "W06", chip: "Frequency", ask: "Raise the pitch at a fixed amplitude",
          law: ["Draw every peak at the same height.", "ys = cy-amplitude*np.cos(phase)"],
          base: "The peaks grow so tall that they almost touch the top of the screen.",
          ours: "The peaks move closer together and stay at their original height." }
      ]
    },
    {
      id: "optics", title: "Optics",
      clips: [
        { id: "W08", chip: "Critical angle", ask: "Trace four beams as they turn at the water surface",
          law: ["Find the critical angle for water and air.", "critical=math.asin(na/nw)"],
          base: "The pink beam swings beneath the surface and stays underwater.",
          ours: "The pink beam first reflects inside the water, then emerges into the air." },
        { id: "W02", chip: "Polarization", ask: "Turn a polarizer over a white screen",
          law: ["Calculate how much light gets through.", "transmission = .009+.991*np.cos(angle[t])**2"],
          base: "The covered part of the screen stays white as the sheet turns.",
          ours: "The covered area darkens while the exposed corners stay bright." },
        { id: "B03", chip: "Thin-film interference", ask: "Illuminate a draining soap film with white light",
          law: ["Find optical phase delay across the soap film.", "phase = 4.*np.pi*n*cos_inside*thickness/wavelength"],
          base: "The film shows only faint bands of color.",
          ours: "Bands of rainbow colors move down the soap film as it drains." },
        { id: "W04", chip: "Index matching", ask: "Dip a clear rod into oil",
          law: ["Blend the lower end into the surrounding oil.", "mixed = src + coverage[..., None] * (target - src)"],
          base: "The rod keeps a thick, dark outline below the oil surface.",
          ours: "The submerged end nearly disappears. The top stays visible." },
        { id: "W03", chip: "Negative refraction", ask: "Bend a beam in a negative-index slab",
          law: ["Reverse the sign of the refraction angle.", "theta = math.asin(-math.sin(incidence)/1.90)"],
          base: "The beam keeps heading down inside the slab and stops at the edge.",
          ours: "The beam angles up inside the slab and exits on a downward path." }
      ]
    },
    {
      id: "fields", title: "Electromagnetism",
      clips: [
        { id: "L06", chip: "Conductivity", ask: "Compare pure water and salt water",
          law: ["Keep the bulb beside pure water dark.", "put(t,x0,y0,unlit,a,0.24)"],
          base: "The left bulb glows even though pure water barely conducts.",
          ours: "Only the salt water conducts enough current to light its bulb." },
        { id: "B06", chip: "Magnetic braking", ask: "Release a magnet and a plain puck on a copper ramp",
          law: ["Set how far each puck travels down the ramp.", "uv = start+(end-start)*f"],
          base: "Both pucks slide almost side by side.",
          ours: "The silver puck lags as the white puck speeds up." },
        { id: "L02", chip: "Electrostatics", ask: "Bring a charged comb near running water",
          law: ["Bend the stream toward the comb.", "target[t] = base+dx"],
          base: "As the comb approaches from the right, the water bends left, away from it.",
          ours: "The charged comb pulls the stream toward its teeth." }
      ]
    },
    {
      id: "chemistry", title: "Chemistry",
      clips: [
        { id: "M07", chip: "Dye bleaching", ask: "Bubble gas through pink fuchsin solution",
          law: ["Fade the dye as gas dissolves.", "dye*=np.exp(-.078*dissolved)"],
          base: "The liquid bubbles but still looks pink at the end.",
          ours: "The pink color fades until the liquid is nearly clear." },
        { id: "M01", chip: "Methane", ask: "Build a methane molecule",
          baselineNote: "Image to video",
          law: ["Fold the flat bonds into a tetrahedron.", "dirs = planar*(1.0-fold)+tetra*fold"],
          base: "The outer atoms turn into nitrogen, labeled N, and acquire extra bonds.",
          ours: "Four hydrogens, labeled H, each bond to the same carbon." },
        { id: "M08", chip: "Milk curdling", ask: "Stir vinegar into warm milk",
          law: ["Form curds where the acid builds up.", "coag += (1.-coag)*smoothstep(.32,.93,acid)*.047"],
          base: "The milk stays mostly smooth as the spoon moves through it.",
          ours: "Small white curds appear in the pale yellow liquid." },
        { id: "M02", chip: "Acetylene", ask: "Join two carbon atoms in acetylene",
          baselineNote: "Image to video",
          law: ["Bring the carbon atoms together.", "separation=mix(420.,260.,approach)"],
          base: "One isolated set of orbitals spins in place. No molecule forms.",
          ours: "The orbitals join around two carbon atoms, with a hydrogen at each end." },
        { id: "D04", chip: "Iodine vapor", ask: "Add water to aluminum and iodine powder",
          law: ["Advect and diffuse violet iodine gas upward.", "vapor=sat(blur(vapor,1.8)*.982+.19*emission)"],
          base: "The powder stays dark. No visible vapor rises.",
          ours: "A violet plume rises from the powder and spreads above the dish." },
        { id: "M03", chip: "Redox indicator", ask: "Shake a yellow indicator solution",
          law: ["Estimate oxygen uptake from shaking.", "oxygen += .19*(float(drive[t])-oxygen)"],
          base: "The liquid sloshes up the glass and stays yellow.",
          ours: "The liquid turns red as the flask is shaken." }
      ]
    },
    {
      id: "manipulation", title: "Robotics",
      clips: [
        { id: "E13", chip: "Grasp and release", ask: "Put the pink flowers in the vase",
          law: ["Release the stems in the vase.", "release=ease(96,104,t)"],
          base: "The robot still grips the stems when the clip ends.",
          ours: "The fingers open and the hand moves away. The flowers stay in the vase." },
        { id: "E02", chip: "Half turn", ask: "Turn the chair 180 degrees",
          law: ["Finish the turn at 180 degrees.", "final=render(math.pi)"],
          base: "The robot stops partway through the turn, with the seat facing the camera.",
          ours: "The chair turns through 180 degrees and faces the robot." },
        { id: "E07", chip: "Dual grippers", ask: "Roll dough with two grippers",
          law: ["Measure the span of the rolling pin.", "length=np.hypot(r-l,d-b)"],
          base: "A T-shaped roller turns into a straight pin during the handoff.",
          ours: "The straight pin keeps its shape as both grippers roll the dough." }
      ]
    }
  ],

  // Worlds that take keys. A few rules keep the state (world/scenes/<id>.rules.js, where each `law` line is
  // copied from) and the video model paints the frames they drew: media/world/<id>-<style>/.
  acts: {
    id: "actions", title: "Action control",
    lede: "A world model steered by words alone is unstable, and one that calls a language model to steer every step is slow as well. Here code holds the control, and diffusion brings the invention and the light.",
    points: [
      ["A coding agent writes the rules once", "Each world is a few kilobytes of code: how the car answers the gas, when a fruit parts in two."],
      ["The rules play on their own", "Keys run straight through the code. No language model is called while the world plays, so nothing waits on one."],
      ["Words choose the scene", "The frozen video model paints the frames the rules drew. Another prompt sets the same play in another place, light or weather."]
    ],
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
    ["H09", "Remove the dog and leave the red blanket still"],
    ["H02", "Change the yellow dress to navy"],
    ["H03", "Remove one worker and blur the machinery"],
    ["H08", "Put the presenter in a digital command center"],
    ["H07", "Add black cat-eye sunglasses"],
    ["N01", "Make a bicycle pedal itself"],
    ["N07", "Make wine flow back up"],
    ["N03", "Fill the shelf with copies of one book"],
    ["N06", "Make a split apple whole again"],
    ["N08", "Drop a glass through a solid table"],
    ["V01", "Color only the three-way overlap"],
    ["V08", "Visit the tree level by level and record each number"],
    ["V02", "Trace one path through the maze"],
    ["V04", "Move each shape onto its outline"],
    ["V06", "Solve the quartic equation step by step"],
    ["V07", "Find the radius of the inscribed circle"],
    ["C13", "Hit the first domino with the rotating stick"],
    ["C14", "Fire three shots at the same speed from different angles"],
    ["C03", "Remove the ball resting on the table"],
    ["L03", "Release two balls at the same height"],
    ["C02", "Remove the falling red-capped bottle"],
    ["E12", "Release the blue block on the overhang"],
    ["L05", "Connect two springs end to end"],
    ["C11", "Make the towel slip off the cabinet door"],
    ["F12", "Open the water and sand funnels together"],
    ["F13", "Let the oil settle in four connected tubes"],
    ["F09", "Keep pouring into a full glass"],
    ["D01", "Compare capillary rise in water and oil"],
    ["D03", "Pour oil and food coloring into water"],
    ["T01", "Lower a lit match into a glass of water"],
    ["S03", "Lift a warm hand from the desk"],
    ["D02", "Drop water onto a 250 °C pan"],
    ["W07", "Increase the vibration frequency of a plate covered in salt"],
    ["W01", "Hold two flame peaks in place"],
    ["W06", "Raise the pitch at a fixed amplitude"],
    ["W08", "Trace four beams as they turn at the water surface"],
    ["W02", "Turn a polarizer over a white screen"],
    ["B03", "Illuminate a draining soap film with white light"],
    ["W04", "Dip a clear rod into oil"],
    ["W03", "Bend a beam in a negative-index slab"],
    ["L06", "Compare pure water and salt water"],
    ["B06", "Release a magnet and a plain puck on a copper ramp"],
    ["L02", "Bring a charged comb near running water"],
    ["M07", "Bubble gas through pink fuchsin solution"],
    ["M01", "Build a methane molecule"],
    ["M08", "Stir vinegar into warm milk"],
    ["M02", "Join two carbon atoms in acetylene"],
    ["D04", "Add water to aluminum and iodine powder"],
    ["M03", "Shake a yellow indicator solution"],
    ["E13", "Put the pink flowers in the vase"],
    ["E02", "Turn the chair 180 degrees"],
    ["E07", "Roll dough with two grippers"]
  ]
};
