"""Build the editable rest mesh before the Blender step."""

import sys
from mesh import finish
from rig import skeleton, sides
from gear import accessories
from arms import sleeves
from head import head
from wardrobe import dress

skeleton()
head()
if "study" not in sys.argv:
    dress()
    accessories()
    for side, s in sides:
        sleeves(side, s)
finish()
