<?php
include_once("../connections/connection.php");


	//get student Registration No.
	$reg = $_POST['studid'];
	//get student ID
	$id_query = mysql_query("SELECT studid from schoolinfo.student_tb
					WHERE regno = '$reg'");
		$tuc = mysql_fetch_array($id_query);
		$st_reg =$tuc['studid'];
	
	
	//get current session 
	$qu_ses = mysql_query("SELECT distinct(session) as sec from schoolassess.assessment
							WHERE studid = '$st_reg' order by sec asc") or die(mysql_error());
	

		
	// get student details
	
	
	$qu_stud = mysql_query("SELECT regno, concat(lname, ' ', fname, ' ', IFNULL(mname,' '))as name, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid, dob
							from schoolinfo.student_tb  as t1
							left join schoolassess.assessment as t3 on t3.studid = t1.studid
							left JOIN schoolinfo.class as t2 on t2.cid = t3.cid
							WHERE regno ='$reg'") or die(mysql_error());
	$row_stud = mysql_fetch_array($qu_stud);
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Transcript</title>
<style type="text/css">
.colmail {	color: #006;
}
</style>
</head>

<body>

<table width="98%" border="0" style="font-size:13px; font-family:'Times New Roman', Times, serif;" cellpadding="3" cellspacing="1">
  <tr> 
    	<td width="23%" rowspan="5" align="right"><img src="../image/Jasikan Logo Logo 2.JPG" height="100" width="110" /></td>
        <td align="left" colspan="7" style="font-size:28px; color: #006;"><strong>ST. FRANCIS' COMPLEX SCHOOL </strong></td>
    </tr>
    <tr> 
    	<td colspan="2"><strong>P. O. BOX 136  </strong></td>
    	<td colspan="5" class="THFG" align="left">LEAD DON'T BE LED</td>
    	
    </tr>
    <tr> 
    	<td colspan="7"><strong>JASIKAN BUEM </strong></td>
        
    </tr>
    <tr> 
    	
        <td align="left" colspan="7">Tel: 0242911808, 0246504604, 0243404027</td>
       
    </tr>
    <tr> 
    	
        <td colspan="7" align="left" class="colmail">Email: jasikanstfrancis@yahoo.com</td>
    
    </tr>
    <tr> 
    	<td colspan="8"> <hr style="color:#903" /> </td>
               
    </tr>
  <tr align="center" style="font-size:24px; font-family:'Times New Roman', Times, serif; font-weight:bold; text-decoration:underline">
    <td colspan="7">PUPIL'S STATMENT OF RESULT<br />
 </td>
    <td rowspan="5"><img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="110" id="pics"/></td>
  </tr>
   
  <tr>
    <td colspan="5"><strong>Name of Studen</strong>t:
    <?php  echo strtoupper($row_stud['name']); ?> </td>
    <td colspan="2"><strong>Registration No.:</strong> <?php  echo $row_stud['regno'];?></td>
  </tr>
   <tr>
    <td colspan="3"><strong>Date of Birth</strong>: 
    <?php   
		
						$yr = substr($row_stud['dob'],0,4);
						$mt = substr($row_stud['dob'],5,2);
						$dy = substr($row_stud['dob'],8,2);
						
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						?>
    </td>
    <td colspan="2"><strong>Sex</strong>:
     <?php  
			$gend = $row_stud['sex'];
			if($gend =='M')
			{
				echo "MALE"; 
			}
			else
			{
				echo "FEMALE";
			}
		?></td>
    <td colspan="2">&nbsp;</td>
  </tr>
   <tr>
    <td><strong>Classified Class:</strong></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2"><strong>Class Position</strong>:</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <?php
    $sn = 0;
  while($sess = mysql_fetch_array($qu_ses))
	{
		$sn++;
	$csession = $sess['sec'];
	
	
	$qu_class = mysql_query("SELECT distinct(t1.studid) as stid, t3.regno, t1.session, t1.cid,t4.class  from schoolassess.assessment as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
							LEFT JOIN schoolinfo.student_tb as t3 on t3.studid = t1.studid
							LEFT JOIN schoolinfo.class as t4 on t4.cid = t1.cid
							WHERE t3.regno = '$reg' and  t1.session = '$csession'")  or die(mysql_error());
	$qu_class1 = mysql_fetch_array($qu_class);
		
	$class = $qu_class1['cid'];
	$class_01 = $qu_class1['class'];
	$stud_reg = $qu_class1['stid'];
		
		//get assessment variables
	$qu_assess = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.remarks 
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE regno = '$reg' and session ='$csession'")  or die(mysql_error());
		
	
	$query_next = mysql_query("SELECT * from schoolassess.head_remarks WHERE session ='$csession'")  or die(mysql_error());
	$row_next = mysql_fetch_array($query_next);
	
		// get student grade
		$qu_core = mysql_query("SELECT sum(grade)as gtr , sum(total) as mk from schoolassess.assessment as t1
left JOIN schoolinfo.subject as t2 on t2.code = t1.code
where	studid = '$stud_reg' and session = '$csession' and t2.cor =1")  or die(mysql_error());
$rw_core = mysql_fetch_array($qu_core);
$core = $rw_core['gtr'];
$cmk = $rw_core['mk'];


//get other subjects
$qu_other = mysql_query("SELECT t2.subject_name,grade as gdr, total from schoolassess.assessment as t1
left JOIN schoolinfo.subject as t2 on t2.code = t1.code
WHERE grade != 'IC' and grade != '' and studid = '$stud_reg' and t2.cor = 0 and session = '$csession'
order by grade asc
limit 2")  or die(mysql_error());
	$oth_sum = 0;
	$mark = 0;
while($rw_other = mysql_fetch_array($qu_other))
{
	$oth_sum += $rw_other['gdr'];
	$mark += $rw_other['total'];
}
	
	$tmark = $cmk + $mark;
	$tmgrd = $core + $oth_sum;
	
  ?>
   <tr>
    <td><strong>Academic Year</strong>:
     <?php
	$qu_yer = mysql_query("SELECT year from schoolinfo.academic_year
						WHERE session = '$csession' LIMIT 1");
			$qu_yer1 = mysql_fetch_array($qu_yer);
	 		echo $qu_yer1['year']; ?></td>
    <td colspan="2"><strong>Registered Class: </strong><?php echo $class_01; ?></td>
    <td colspan="3"><strong>Term:
        <?php 
			$trm = substr($csession,4,1);
			if($trm ==1)
			{
			echo " FIRST";
			}
			else if ($trm ==2)
			{
				echo " SECOND";
			}
			else if ($trm == 3)
			{
				echo "THIRD";
				
			}
		$num = 1;
			 
		  ?>
    </strong></td>
    <td>&nbsp;</td>
    <?php
	if($sn == 1)
		{
	?>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td rowspan="2"><strong>Subject</strong></td>
    <td><strong>Class score</strong></td>
    <td><strong>Exams Score</strong></td>
    <td><strong>Total Score</strong></td>
    <td colspan="3"><strong>Grade</strong></td>
    <td><strong>Remarks</strong></td>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td>50%</td>
    <td>50%</td>
    <td>100%</td>
    <td colspan="3" align="center">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <?php
		}
		else
		{
  ?>
  		</tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td><strong>Session <?php  echo "  ".$sn; ?></strong></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="3">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <?php
		}
		while($row_assess = mysql_fetch_array($qu_assess))
		{
			if($num%2 ==1)
			{
	?>
   <tr style="background-color:#FFF; font-weight:bold; ">
    <td><?php  echo $row_assess['subject_name']; ?></td>
    <td align="center"><?php  echo $row_assess['pclass']; ?></td>
    <td align="center"><?php  echo $row_assess['texam']; ?></td>
    <td align="center"><?php  echo $row_assess['total']; ?></td>
    <td colspan="3" align="center"><?php  echo $row_assess['grade']; ?></td>
    <td><?php  echo $row_assess['remarks']; ?></td>
  </tr>
  <?php
			}
			if($num%2 ==0)
			{
	?>
   <tr style="background-color:#DDD; font-weight:bold; ">
    <td><?php  echo $row_assess['subject_name']; ?></td>
    <td align="center"><?php  echo $row_assess['pclass']; ?></td>
    <td align="center"><?php  echo $row_assess['texam']; ?></td>
    <td align="center"><?php  echo $row_assess['total']; ?></td>
    <td colspan="3" align="center"><?php  echo $row_assess['grade']; ?></td>
    <td><?php  echo $row_assess['remarks']; ?></td>
  </tr>
  
  <?php
			}
			$num++;
		}
	?>
  
   <tr style="background-color:#000; font-family:Georgia, 'Times New Roman', Times, serif; font-size:14px; font-weight:bold; color:#FFF">
    <td height="36">Total Aggregate</td>
    <td colspan="2" style="font-size:10px; font-weight:300; text-align:center">Raw score for six subjects<br />
     (Core and Best Two)</td>
    <td align="center"><?php echo $tmark; ?></td>
    <td colspan="3" align="center"><?php   echo $tmgrd; ?></td>
    <td>
      <?php
		if($tmark > 500)
		{
			echo "EXCELLENT";
		}
		else if($tmark > 450)
		{
			echo "VERY GOOD";
		}
		else if($tmark > 400)
		{
			echo "GOOD";
		}
		else if($tmark > 350)
		{
			echo "AVERAGE";
		}
		else if($tmark > 300)
		{
			echo "PASS";
		}
		else 
		{
			echo "FAIL";
		}
	
	?>
    </td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
   
   

<?php
	}
	
	
	mysql_close($schoolcon);
?>
</table>
</body>
</html>