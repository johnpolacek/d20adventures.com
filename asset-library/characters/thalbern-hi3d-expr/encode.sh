set -e
ffmpeg -loglevel error -y -framerate 30 -i proof/thalbern-hand-sculpt/%d.jpg -framerate 30 -i proof/thalbern-hi3d-expr/%d.jpg -f f32le -ar 24000 -ac 1 -i proof/line.raw \
-filter_complex "
[0:v][1:v]hstack,format=yuv420p,split=3[full][a][b];
[a]trim=end_frame=55,setpts=2*(PTS-STARTPTS),crop=360:360:124:246,scale=608:608:flags=lanczos[detailA];
[b]trim=end_frame=55,setpts=2*(PTS-STARTPTS),crop=360:360:732:246,scale=608:608:flags=lanczos[detailB];
[detailA][detailB]hstack,fps=30[detail];
[full][detail]concat=n=2:v=1:a=0,pad=1216:676:0:68:color=0x191613,
drawbox=x=607:y=0:w=2:h=676:color=0x8c765b:t=fill,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Original  /  Shader':fontsize=26:fontcolor=0xffefd3:x=304-text_w/2:y=20,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Trial  /  GNM':fontsize=26:fontcolor=0xffefd3:x=912-text_w/2:y=20,
drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:text='Half speed':fontsize=18:fontcolor=0xffefd3:box=1:boxborderw=8:boxcolor=0x191613@0.85:x=(w-text_w)/2:y=630:enable='gte(t,10.26)'[v];
[2:a]apad=whole_len=123200,atrim=end_sample=123200,aloop=loop=1:size=123200,apad=pad_dur=3.7[aud]" \
-map '[v]' -map '[aud]' -c:a aac -b:a 112k -c:v libx264 -threads 2 -preset fast -crf 16 -movflags +faststart -shortest proof/Thalbern-talking.mp4
