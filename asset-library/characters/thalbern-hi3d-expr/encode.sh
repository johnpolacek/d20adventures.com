set -eu
samples=$(($1 * 800))
fullFrames=$(($1 * 2))
ffmpeg -loglevel error -y -framerate 30 -i proof/thalbern-hand-sculpt/%d.jpg -framerate 30 -i proof/thalbern-hi3d-expr/%d.jpg -i "$2" \
-filter_complex "
[0:v][1:v]hstack,trim=end_frame=${fullFrames},format=yuv420p,split=3[full][a][b];
[a]trim=end_frame=55,setpts=2*(PTS-STARTPTS),crop=360:360:124:246,scale=608:608:flags=lanczos[detailA];
[b]trim=end_frame=55,setpts=2*(PTS-STARTPTS),crop=360:360:732:246,scale=608:608:flags=lanczos[detailB];
[detailA][detailB]hstack,fps=30[detail];
[full][detail]concat=n=2:v=1:a=0,pad=1216:676:0:68:color=0x191613,
drawbox=x=607:y=0:w=2:h=676:color=0x8c765b:t=fill,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Original  /  Shader':fontsize=26:fontcolor=0xffefd3:x=304-text_w/2:y=20,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Trial  /  GNM':fontsize=26:fontcolor=0xffefd3:x=912-text_w/2:y=20,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Half speed':fontsize=18:fontcolor=0xffefd3:box=1:boxborderw=8:boxcolor=0x191613@0.85:x=(w-text_w)/2:y=630:enable='gte(n,${fullFrames})'[v];
[2:a]apad=whole_len=${samples},atrim=end_sample=${samples},asplit[normal][slow];
[normal]aloop=loop=1:size=${samples}[twice];
[slow]atrim=end_sample=44000,atempo=0.5,apad=pad_dur=0.1[close];
[twice][close]concat=n=2:v=0:a=1[aud]" \
-map '[v]' -map '[aud]' -c:a aac -b:a 112k -c:v libx264 -threads 2 -preset fast -crf 16 -movflags +faststart -shortest proof/Thalbern-talking.mp4
