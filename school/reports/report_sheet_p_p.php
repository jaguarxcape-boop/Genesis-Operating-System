<?php
include_once("../connections/connection.php");

	$gt_sess = $_POST['sess'];
	$sex = $_POST['sex'];
	
	
	//get current session 
	$qu_ses = mysql_query("SELECT year, session, next_session from schoolinfo.academic_year
							WHERE session = '$gt_sess'");
	$sess = mysql_fetch_array($qu_ses);
	$ntx_sec = $sess['next_session'];
	$rtyear = $sess['year'];
	
	$class = $_POST['class'];
	$clf = $_POST['classgt1'];
	$lv = mysql_query("SELECT levelid from schoolinfo.class WHERE cid = '$class'") or die(mysql_error());
	$vl = mysql_fetch_array($lv);
	$level = $vl['levelid'];
	
	if($class =='')
	{
		header("Location: report_sheet1.php"); exit;
	}
	if ($clf == '')
	{
		$qu_class = mysql_query("SELECT distinct(t1.studid), t3.regno, t1.session from schoolassess.assessment as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
							LEFT JOIN schoolinfo.student_tb as t3 on t3.studid = t1.studid
	WHERE t2.cid = '$class' and  t1.session = '$gt_sess' and t3.transfere =0 AND t3.sex= '$sex' 
	");
	}
	else
	
	{
		$qu_class = mysql_query("SELECT distinct(t1.studid), t3.regno, t1.session from schoolassess.assessment as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
							LEFT JOIN schoolinfo.student_tb as t3 on t3.studid = t1.studid
	WHERE t2.cid = '$class' and  t1.session = '$gt_sess' and t3.transfere =0 AND t3.sex= '$sex' AND cfid = '$clf'
	");
	}
	
	//and t3.cfid = '$clf'
	// get class teacher
	if($clf == 0)
	{
	$tch_query = mysql_query("SELECT t1.staffid, t2.cid, concat(title, ' ', fname, ' ', IFNULL(mname, ' '),' ', lname)as fulname 
						from schoolinfo.staff_tb as t1
						left JOIN schoolinfo.teacher_class as t2 on t2.staffid = t1.staffid
						WHERE cid = '$class' and t2.session = '$gt_sess'");//and cfid = '$clf'
	}
	else
	{
		$tch_query = mysql_query("SELECT t1.staffid, t2.cid, concat(title, ' ', fname, ' ', IFNULL(mname, ' '),' ', lname)as fulname 
						from schoolinfo.staff_tb as t1
						left JOIN schoolinfo.teacher_class as t2 on t2.staffid = t1.staffid
						WHERE cid = '$class' and t2.session = '$gt_sess' and cfid = '$clf'");
						
	}
	$tch_rs = mysql_fetch_array($tch_query);
	 
	// get student details
	while($get_class = mysql_fetch_array($qu_class))
	{
	$st_class = $get_class['regno'];
	$studid = $get_class['studid'];
	$qu_stud = mysql_query("SELECT regno, concat(fname, ' ', IFNULL(mname,' '), ' ', lname)as name, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid, t1.daystatus, t4.clfd
							from schoolinfo.student_tb  as t1
							left join schoolassess.assessment as t3 on t3.studid = t1.studid
							left JOIN schoolinfo.class as t2 on t2.cid = t3.cid
							left JOIN schoolinfo.classified_cls as t4 on t4.cfid = t1.cfid
							WHERE regno ='$st_class' and t3.session ='$gt_sess' and 
							t1.transfere =0") or die(mysql_error());
	$row_stud = mysql_fetch_array($qu_stud);
	
	// get position in class
	$position_query = mysql_query("SELECT position, total from schoolassess.position
									where studid = '$studid' and session = '$gt_sess'");
	$position_fetch = mysql_fetch_array($position_query);
	
	//get assessment variables
	$qu_assess = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.remarks, t1.position 
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE regno = '$st_class' and session ='$gt_sess'");
								
	//get teacher remarks, conduct etc from teacher remarks table
	
	$query_teach_remarks = mysql_query("SELECT studid, session, t1.cid, attendace_in, attendance_out,t6.remarks, headmaster,
	t2.class, t3.attitude, t4.conduct, t5.interest, t1.housemaster 
	from schoolassess.teacher_remarks as t1
	left JOIN schoolinfo.class as t2 on t2.cid = t1.promot
	left JOIN schoolinfo.attitude_tb as t3 on t3.atid = t1.attid
	left JOIN schoolinfo.conduct_tb as t4 on t4.conid = t1.conid
	left JOIN schoolinfo.interest_tb as t5 on t5.inid = t1.inid
	left JOIN schoolinfo.teacher_comment as t6 on t6.thid = t1.thid
	WHERE studid= '$studid' and t1.session ='$gt_sess'") or die(mysql_error());
	
	$row_tech_remarks = mysql_fetch_array($query_teach_remarks);
	
	$query_number = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						where t1.cid = '$class' and t2.transfere =0 and t2.dead = 0 and t2.completed = 0 and t1.session ='$gt_sess'");
	
	$row_number = mysql_fetch_array($query_number);
	
	$query_next = mysql_query("SELECT * from schoolassess.head_remarks WHERE session ='$gt_sess'");
	$row_next = mysql_fetch_array($query_next);
	
	// get studenet fees to be paid
	$fqu_fees = mysql_query("SELECT t1.studid, t1.session, t1.cid, arrears,  term_fees, total_amount 
							from schoolacc.student_fees_list as t1
							left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
							where t1.session ='$ntx_sec' and t2.studid ='$studid'");
		$rs_fees = mysql_fetch_array($fqu_fees);
		
		// get student grade
		$qu_core = mysql_query("SELECT sum(grade)as gtr , sum(total) as mk from schoolassess.assessment as t1
left JOIN schoolinfo.subject as t2 on t2.code = t1.code
where	studid = '$studid' and session = '$gt_sess' and t2.cor =1");
$rw_core = mysql_fetch_array($qu_core);
$core = $rw_core['gtr'];
$cmk = $rw_core['mk'];


//get other subjects
$qu_other = mysql_query("SELECT t2.subject_name,grade as gdr, total from schoolassess.assessment as t1
left JOIN schoolinfo.subject as t2 on t2.code = t1.code
WHERE grade != 'IC' and grade != '' and studid = '$studid' and t2.cor = 0 and session = '$gt_sess'
order by grade asc
limit 2");
	$oth_sum = 0;
	$mark = 0;
while($rw_other = mysql_fetch_array($qu_other))
{
	$oth_sum += $rw_other['gdr'];
	$mark += $rw_other['total'];
}
	
	$tmark = $cmk + $mark;
	$tmgrd = $core + $oth_sum;
	/*echo $tmgrd;
	echo "<br>";
	echo $tmark;*/
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Report Sheet </title>
<style type="text/css">
.colmail {	color: #006;
}
</style>
</head>

<body>

<table width="98%" border="0" style="font-size:13px; font-family:'Times New Roman', Times, serif;" cellpadding="3" cellspacing="1">
  <tr>
    <td colspan="8" align="center" style="font-weight:bold; font-size:28px; font-family:'Times New Roman', Times, serif;color: #006">ST. FRANCIS' COMPLEX SCHOOL</td>
  </tr>
  <tr style="font-size: 11px;font-weight: bold;">
    <td width="22%">&nbsp;</td>
    <td colspan="2" style="font-weight:bold">P. O. BOX 136</td>
    <td width="14%">&nbsp;</td>
    <td width="9%">&nbsp;</td>
    <td colspan="3">LEAD DON'T BE LED</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" style="font-weight:bold; font-size:11px">JASIKAN-BUEM</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td width="6%">&nbsp;</td>
    <td width="9%">&nbsp;</td>
    <td width="17%">&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="4">Tel: 0242911808, 0246504604, 02493404027</td>
    <td colspan="3"><span class="colmail">Email: jasikanstfrancis@yahoo.com</span></td>
  </tr>
  <tr align="center" style="font-size:24px; font-family:'Times New Roman', Times, serif; font-weight:bold; text-decoration:underline">
    <td colspan="8">TERMINAL REPORT SHEET 
 		<br />
 </td>
  </tr>
  <tr>
    <td><strong>Term:</strong></td>
    <td colspan="2">
    <?php 
			$trm = substr($get_class['session'],4,1);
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
		 
		  ?>
    </td>
    <td colspan="2" rowspan="5" align="left">
      <img src="../image/Jasikan Logo Logo 2.JPG" height="90" width="100" alt="School Crest" />
      
    </td>
    <td colspan="2"><strong>Academic Year</strong>: <?php echo $rtyear; ?></td>
    <td rowspan="5">
    <img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="110" id="pics"/>
    </td>
  </tr>
  <tr>
    <td><strong>End of Term:</strong></td>
    <td colspan="2">
    <?php   
		
						$yr = substr($row_next['term_end'],0,4);
						$mt = substr($row_next['term_end'],5,2);
						$dy = substr($row_next['term_end'],8,2);
						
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
		?>    </td>
  </tr>
  <tr>
    <td><strong>Next Term Begins:</strong></td>
    <td colspan="2">
    <?php   
		
						$yr = substr($row_next['next_term'],0,4);
						$mt = substr($row_next['next_term'],5,2);
						$dy = substr($row_next['next_term'],8,2);
						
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
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td><strong>Promoted To:</strong></td>
    <td colspan="2"><?php echo strtoupper($row_tech_remarks['class']);  ?></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td width="11%">&nbsp;</td>
    <td width="12%">&nbsp;</td>
    
    <td>&nbsp;</td>
     <td>&nbsp;</td>
  </tr>
  
  <tr>
    <td colspan="5"><strong>Name of Studen</strong>t:
    <?php  echo strtoupper($row_stud['name']); ?> </td>
    <td colspan="3"><strong>Registration No.:</strong> <?php  echo $row_stud['regno'];?></td>
  </tr>
   <tr>
    <td colspan="3"><strong>Registered Class: </strong><?php echo $row_stud['class']; ?></td>
    <td colspan="2"><strong>Class Enrolment: </strong>      
     <?php  
			echo "  ".$row_number['id'];
		?></td>
    <td colspan="3"><strong>Status:</strong> <?php echo $row_stud['daystatus']; ?></td>
  </tr>
   <tr>
    <td><strong>Classified Class:&nbsp;&nbsp;</strong><?php echo $row_stud['clfd']; ?></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2"><strong>Total Score:</strong> <?php echo $position_fetch['total']; ?></td>
    <td colspan="3">&nbsp;</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td rowspan="2"><strong>Subject</strong></td>
    <td><strong>Class score</strong></td>
    <td><strong>Exams Score</strong></td>
    <td><strong>Total Score</strong></td>
    <td><strong>Grade</strong></td>
    <td colspan="2">Position</td>
    <td><strong>Remarks</strong></td>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td>50%</td>
    <td>50%</td>
    <td>100%</td>
    <td align="center">&nbsp;</td>
    <td colspan="2" align="center">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  
  <?php
		$num = 1;
	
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
    <td align="center"><?php  echo $row_assess['grade']; ?></td>
    <td colspan="2" align="center"><?php  echo $row_assess['position']; ?></td>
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
    <td align="center"><?php  echo $row_assess['grade']; ?></td>
    <td colspan="2" align="center"><?php  echo $row_assess['position']; ?></td>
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
    <td align="center"><?php   
					if ($level == 30)
					{	echo $tmgrd;
					}else
					{
					}
	
	 ?></td>
    <td colspan="2" align="center"><?php //echo $position_fetch['position']; ?></td>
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
    <td colspan="2" rowspan="5">
    <table width="100%" border="1" cellpadding="0" cellspacing="0">
     
      <tr>
       <td align="center"><strong>Score</strong></td>
        <td align="center"><strong>Grade/Remarks</strong></td>
      </tr>
      
     <tr>
        <td align="center">90 - 100</td>
        <td align="center">1</td>
      </tr>
      <tr>
        <td align="center">80 - 100</td>
        <td align="center">2</td>
      </tr>
      <tr>
        <td align="center">75 - 79</td>
        <td align="center">3</td>
      </tr>
      <tr>
        <td align="center">70 - 74</td>
        <td align="center">4</td>
      </tr>
      <tr>
        <td align="center">65 - 69</td>
        <td align="center">5</td>
      </tr>
      <tr>
        <td align="center">60 - 64</td>
        <td align="center">6</td>
      </tr>
      <tr>
        <td align="center">55 - 59 </td>
        <td align="center">7</td>
      </tr>
      <tr>
        <td align="center">50 - 54 </td>
        <td align="center">8</td>
      </tr>
      <tr>
        <td align="center">0 - 49</td>
        <td align="center">9</td>
      </tr>
      
    </table>
    </td>
  </tr>
   <tr>
    <td><strong>Attendance: </strong> <?php echo $row_tech_remarks['attendace_in'];  ?></td>
    <td>&nbsp;</td>
    <td colspan="2"><strong>Out of: </strong> <?php echo $row_next['atten_out'];  ?></td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><br/>
    <span class="ng"><strong>Conduct </strong>: </span>....<?php echo strtoupper($row_tech_remarks['conduct']);  ?></td>
    <td colspan="2">&nbsp;</td>
  </tr>
   <tr>
    <td colspan="4"><br />
     <span class="ng"><strong>Interest </strong>: </span>..........<?php echo strtoupper($row_tech_remarks['interest']);  ?></td>
    <td colspan="2">&nbsp;  </td>
  </tr>
  <tr>
    <td colspan="6"><strong><br />
    <span class="ng"> Class Teacher's Remarks</span></strong><span class="ng">: </span>.......<?php echo strtoupper($row_tech_remarks['remarks']);  ?></td>
  </tr>
   <tr>
    <td colspan="6"><br />
    	 <span class="ng"> <strong>Class Teacher's Name</strong>: </span>.....<?php echo $tch_rs['fulname'];  ?></td>
    <td colspan="2" rowspan="3"><table width="100%" border="1" cellpadding="0" cellspacing="0">
      <tr>
        <td colspan="2" align="center"><strong>School Fees (GH</strong>¢          <strong> )</strong></td>
        </tr>
      <tr>
        <td width="67%"><strong>Fee Arrears</strong></td>
        <td width="33%" align="center">
        <?php   echo $rs_fees['arrears'] ;?>
        </td>
      </tr>
      <tr>
        <td><strong>Fee (Next Term)</strong></td>
        <td align="center"><?php   echo $rs_fees['term_fees'] ;?></td>
      </tr>
      <tr>
        <td><strong>Total</strong></td>
        <td align="center"><?php   echo $rs_fees['total_amount'] ;?></td>
      </tr>
    </table></td>
  </tr>
  <tr>
    <td colspan="6"><br />
    <?php
    
		$dd = $row_stud['daystatus'];
		if($dd == 'Boarder')
		{
			?>
            
    	 <span class="ng"> <strong>House Master's Remarks</strong>: </span>.....
         <?php
		 
         	echo strtoupper($row_tech_remarks['housemaster']); 
    
		}
	?>
    </td>
  </tr>
   <tr>
    <td colspan="6"> <br /><span class="ng"><strong>Headteacher's Signature</strong> </span><span class="font_fot"> 
    <img src="../setting/head_viewpics.php?id=1" alt="student picture" height="50" width="190" id="pics"/></span></td>
  </tr>
</table>
<br style="page-break-after:always" />
<?php

	}
	
	mysql_close($schoolcon);
?>
</body> 
</html>