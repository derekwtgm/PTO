import resource, subprocess, sys, time
t=time.time(); r=subprocess.run(sys.argv[2:], stdout=open(sys.argv[1],'w'))
print('exit', r.returncode, 'seconds %.2f'%(time.time()-t), 'maxrssKiB', resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)
