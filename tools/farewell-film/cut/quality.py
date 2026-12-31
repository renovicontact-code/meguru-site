"""python3 quality.py KIND FILE      SSIM / PSNR of a delivered film against the lossless frames, worst moments"""
import sys, re, subprocess
C=__import__('os').environ['FILM'] + '/cut/'; k,f=sys.argv[1:3]; sys.path.insert(0,C); from encode import feed, SIZE
p=feed(k); r=subprocess.run(['nice','-n','12','ffmpeg','-hide_banner','-v','error','-threads','2','-i',f,'-f','rawvideo','-s','%dx%d'%SIZE[k],'-r','30','-pix_fmt','yuv420p','-i','-','-lavfi','[0:v]settb=1/30,setpts=N[a];[1:v]settb=1/30,setpts=N[b];[a][b]ssim=stats_file=-','-f','null','-'],stdin=p.stdout,stdout=subprocess.PIPE); p.wait()
v=[(int(m.group(1))-1,float(m.group(2)),float(m.group(3))) for m in re.finditer(r'n:(\d+) Y:([\d.]+).*?All:([\d.]+)',r.stdout.decode())]
print(f.split('/')[-1],len(v),'frames  SSIM Y mean %.4f'%(sum(x[1] for x in v)/len(v)),' worst:',[(n,round(y,3)) for n,y,_ in sorted(v,key=lambda x:x[1])[:8]]); print('  per second:',[round(sum(x[1] for x in v[i:i+30])/len(v[i:i+30]),3) for i in range(0,450,30)])
