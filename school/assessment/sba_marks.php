<?php
	include_once("../connections/connection.php");
	
	//get form variables
	$csession = $_POST['sess'];
	$class = $_POST['class'];
	
	//get number on roll
	$query_number = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						where t1.cid = '$class' and t2.transfere =0 and t2.dead = 0 and t2.completed = 0 and t1.session ='$csession' 
						") or die(mysql_error());
						
	//get academic year 
	$qu_ses = mysql_query("SELECT year, session, next_session from schoolinfo.academic_year
							WHERE session = '$csession'") or die(mysql_error());
	$sess = mysql_fetch_array($qu_ses);
	$rtyear = $sess['year'];
	$term = substr($csession,4,1);
	
	$row_number = mysql_fetch_array($query_number);
	//get school data
	$sch_query = mysql_query("SELECT school_name, address from schoolinfo.school_data") or die(mysql_error());
	$sch_fetch = mysql_fetch_array($sch_query);
	
	// get form
	$quclass = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$class'");
	$row_class = mysql_fetch_array($quclass);
	
	// get all subject in each class
	$query_class_subject = mysql_query("SELECT code, subject_name from schoolinfo.subject as t1
							left JOIN schoolinfo.class as t2 on t2.deptid = t1.deptid
							where t2.cid = '$class' order by cor desc") or die (mysql_error());
	
	while($row_class_subject = mysql_fetch_array($query_class_subject))
	{
		$code = $row_class_subject['code'];
						
						
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>SBA</title>
</head>

<body>
<table width="100%" >
  <tr>
    <td width="3%">&nbsp;</td>
    <td width="3%">&nbsp;</td>
    <td width="9%">&nbsp;</td>
    <td colspan="8" align="center">SCHOOL BASED ASSESSMENT (SBA)</td>
    <td width="6%">&nbsp;</td>
    <td width="3%">&nbsp;</td>
    <td width="3%">&nbsp;</td>
    <td width="4%">&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td width="7%">&nbsp;</td>
    <td width="11%">&nbsp;</td>
    <td colspan="3" align="center">RECORD FORM</td>
    <td width="9%">&nbsp;</td>
    <td width="9%">&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="8"><strong>Name of School</strong>: <?php echo $sch_fetch['school_name'];  ?></td>
    <td colspan="7"><strong>Class</strong>:
<?php  echo $row_class['class'] ;?></td>
  </tr>
  <tr>
    <td colspan="8"><strong>Name of Teacher</strong>:
    <?php
		//get teacher for each subject
		$tc_query = mysql_query("SELECT t1.staffid, concat(t2.title, ' ', t2.lname, ' ', IFNULL(t2.mname, ' '), ' ', fname) as bname 
								 from schoolinfo.teacher_subject as t1 
								left JOIN schoolinfo.staff_tb as t2 on t2.staffid = t1.staffid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE t1.code ='$code' AND t1.session = '$csession' and t1.cid = '$class'") 
								or die(mysql_error());
		$tc_ft = mysql_fetch_array($tc_query);
			echo $tc_ft['bname'];
	?>
    </td>
    <td colspan="7"><strong>No. on roll: </strong> <?php $yt = $row_number['id']; 
														echo $yt;  ?></td>
  </tr>
  <tr>
    <td colspan="8"><strong>Subject</strong>:
<?php  echo $row_class_subject['subject_name']; ?></td>
    <td colspan="7"><strong>Academic Year</strong>:   <?php  echo $rtyear  ?>&nbsp;&nbsp;&nbsp; &nbsp;&nbsp; <strong>Term</strong>: <?php echo $term ?> 
    &nbsp;&nbsp;&nbsp;&nbsp;
    <strong>OF:</strong> 3 &nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td width="7%">&nbsp;</td>
    <td colspan="2" align="center">&nbsp;</td>
    <td colspan="7"><strong>Class Average</strong>: 
    		<?php
				$gt_sub = mysql_query("SELECT sum(t1.total) tt
							FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class'") 
							or die(mysql_error());
				$ft_sub = mysql_fetch_array($gt_sub);
				
				$tt = $ft_sub['tt'];
				$avg = ($tt/$yt);
				
				echo round($avg,2);
			
			?>
    
    </td>
  </tr>
  </table>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
    <tr style="background-color:#AAA">
    <td width="2%" rowspan="3" style="background-color:#FFF">S/N</td>
    <td width="24%" rowspan="3" style="background-color:#FFF">Name of Student</td>
    <td width="5%" height="22" align="center">1</td>
    <td width="5%" align="center">2</td>
    <td width="5%" align="center">3</td>
    <td width="5%" align="center">4</td>
    <td width="6%" align="center">5</td>
    <td width="6%" align="center">6</td>
    <td width="6%" align="center">7</td>
    <td width="6%" align="center">8</td>
    <td width="6%" align="center">9</td>
    <td width="5%" align="center">10</td>
    <td width="14%" align="center">11</td>
  </tr>
    <tr  style="font-size:10px">
    <td align="center">IND. <br />
      CLASS <br />
      TEST</td>
    <td align="center">GROUP <br /> WORK</td>
    <td align="center">IND. <br /> CLASS  <br />TEST</td>
    <td align="center">PROJ. <br /> WORK</td>
    <td align="center">TOTAL <br /> SBA</td>
    <td align="center">
    <br /> 50%</td>
    <td align="center">EXAM</td>
    <td align="center">50%</td>
    <td align="center">TOTAL <br /> 
      COUMN <br />
      6 + 8</td>
    <td align="center">GRADE</td>
    <td align="center">REMARKS</td>
  </tr>
    <tr style="background-color:#AAA">
    <td align="center">15</td>
    <td align="center">15</td>
    <td align="center">15</td>
    <td align="center">15</td>
    <td align="center">60</td>
    <td align="center">&nbsp;</td>
    <td align="center">100</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
  </tr>
  <?php
  	
	for($i =1; $i <= 2; $i++)
	{
			if($i ==1)
			{
				$sx = 'M'; $gender = "BOYS";
				
			}
			else
			{
				$sx = 'F'; $gender = "GIRLS";
			}
     // get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT t1.studid, t1.code, t3.subject_name, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, ' ') )
	 						as name,ex1, ex2, ex3, ex4, t1.pclass, tclass, t1.texam,exam, t1.total, t1.grade, t1.position, remarks
							FROM schoolassess.assessment as t1
							left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
							left JOIN schoolinfo.subject as t3 on t3.code = t1.code
							WHERE t1.session ='$csession' and t1.code ='$code' and t1.cid='$class' and t2.sex = '$sx'
							order by t2.lname, t2.fname") or die(mysql_error());
		
		?>
        <tr>
    <td>&nbsp;</td>
    <td colspan="3" style="font-size:14px; font-weight:bold"><strong>
      <?php   echo " GENDER: " . $gender;  ?>
    </strong></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center" style="background-color:#AAA">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center" style="background-color:#AAA">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
  </tr>
        <?php					
	  $nu = 1;
  while($row_stud = mysql_fetch_array($qu_pupils))
  {
  ?>
    <tr>
    <td><?php echo $nu;?></td>
    <td><?php  echo $row_stud['name'];?></td>
    <td align="center"><?php  echo $row_stud['ex1'];?></td>
    <td align="center"><?php  echo $row_stud['ex2'];?></td>
    <td align="center"><?php  echo $row_stud['ex3'];?></td>
    <td align="center"><?php  echo $row_stud['ex4'];?></td>
    <td align="center"><?php  echo $row_stud['tclass'];?></td>
    <td align="center" style="background-color:#AAA"><?php  echo $row_stud['pclass'];?></td>
    <td align="center"><?php  echo $row_stud['exam'];?></td>
    <td align="center" style="background-color:#AAA"><?php  echo $row_stud['texam'];?></td>
    <td align="center"><?php  echo $row_stud['total'];?></td>
    <td align="center"><?php  echo $row_stud['grade'];?></td>
    <td align="left"><?php  echo $row_stud['remarks'];?></td>
  </tr>
  
  <?php
  $nu++;
  }
	}
  ?>
    <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
  </tr>
</table>
<br style="page-break-after:always" />
<?php
	}
?>
</body>
</html>