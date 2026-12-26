# go.sh name w spp [args]
n=$1;w=$2;p=$3;shift 3;rm -f $n.exr;(timeout 1500 python3 -u -I scene.py out=$n w=$w spp=$p "$@" >$n.log 2>&1 &);for i in $(seq 1 ${MAXW:-22});do sleep 5;grep -q "^done\|Traceback\|^Error" $n.log&&break;done;grep -a "^built\|^done\|^moss\|^trees\|^rocktex\|Trace\|Error\|  File" $n.log|cut -c1-220|tail;[ -f $n.exr ]&&python3 grade.py i=$n o=$n
