"""python3 grab.py KIND OUT_PREFIX n ...     frames out of the lossless segments"""
import sys, subprocess
C=__import__('os').environ['FILM'] + '/cut/'
k,o=sys.argv[1:3]
for n in map(int,sys.argv[3:]): subprocess.run(['ffmpeg','-v','error','-y','-i',C+'seg/%s-%03d.mkv'%(k,n//50*50),'-vf',"select='eq(n,%d)',scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int"%(n%50),'-frames:v','1','-fps_mode','passthrough','-pix_fmt','rgb24','%s%04d.png'%(o,n)],check=True)
