<?php
	include_once("../connections/connection.php");
	
	// get current session
	$qu_ses = mysql_query("SELECT session, year from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);
	//$gt_sess = $sess['session'];
	
	$gt_sess = $_POST['sess'];
	$rtyear = $sess['year'];
	
	//get members in the class
	$class = $_POST['class'];
	
	if($class =='')
	{
		header("Location: report_sheet1.php"); exit;
	}
	
	$qu_class = mysql_query("SELECT distinct(t1.studid), t3.regno, t1.session from schoolassess.assessment as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
							LEFT JOIN schoolinfo.student_tb as t3 on t3.studid = t1.studid
							WHERE t2.cid = '$class' and t1.session = '$gt_sess'");
	
	
	
	// get student details
	while($get_class = mysql_fetch_array($qu_class))
	{
	$st_class = $get_class['regno'];
	$studid = $get_class['studid'];
	$qu_stud = mysql_query("SELECT regno, concat(lname, ' ', fname, ' ', IFNULL(mname,' '))as name, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid
							from schoolinfo.student_tb  as t1
							left join schoolassess.assessment as t3 on t3.studid = t1.studid
							left JOIN schoolinfo.class as t2 on t2.cid = t3.cid
							WHERE regno ='$st_class' and t3.session ='$gt_sess'") or die(mysql_error());
	$row_stud = mysql_fetch_array($qu_stud);
	
	//get assessment variables
	$qu_assess = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.remarks 
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE regno = '$st_class' and session ='$gt_sess'");
								
	//get teacher remarks, conduct etc from teacher remarks table
	
	$query_teach_remarks = mysql_query("SELECT studid, session, t1.cid, attendace_in, attendance_out,t6.remarks, headmaster,
										t2.class, t3.attitude, t4.conduct, t5.interest 
										from schoolassess.teacher_remarks as t1
										left JOIN schoolinfo.class as t2 on t2.cid = t1.promot
										left JOIN schoolinfo.attitude_tb as t3 on t3.atid = t1.attid
										left JOIN schoolinfo.conduct_tb as t4 on t4.conid = t1.conid
										left JOIN schoolinfo.interest_tb as t5 on t5.inid = t1.inid
										left JOIN schoolinfo.teacher_comment as t6 on t6.thid = t1.thid
										WHERE studid= '$studid' and session = '$gt_sess'") or die(mysql_error());
	
	$row_tech_remarks = mysql_fetch_array($query_teach_remarks);
	
	$query_number = mysql_query("SELECT count(distinct(t1.studid)) as id from schoolassess.assessment as t1
						left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
						where t1.cid = '$class' and t2.transfere =0 and t2.dead = 0 and t2.completed = 0 and t1.session =20131");
	
	$row_number = mysql_fetch_array($query_number);
	
	$query_next = mysql_query("SELECT * from schoolassess.head_remarks WHERE session ='$gt_sess'");
	$row_next = mysql_fetch_array($query_next);
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Report Sheet</title>
<style type="text/css">
.font_foot {
	font-family: "Times New Roman", Times, serif;
}
.font_fot {
	font-size: 12px;
	font-weight: bold;
}
.f {
	font-weight: bold;
}
body p {
	font-size: 12px;
}
body p {
	font-family: "Times New Roman", Times, serif;
}
.THFG {
	font-size: 11px;
	font-weight: bold;
}
body p {
	font-weight: bold;
}
GFGG {
	font-weight: bold;
}
Boldg {
	font-weight: bold;
}
.bjd {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: normal;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.gf {
	font-weight: bold;
	color: #000;
}
.colmail {
	color: #006;
}
</style>
</head>

<body>

<table border="0" width="98%" align="center" style=" font-family:'Times New Roman', Times, serif; font-size:13px"  cellpadding="3" >

	<tr> 
    	<td width="23%" rowspan="5" align="right"><img src="../image/Jasikan Logo Logo 2.JPG" height="100" width="110" /></td>
        <td align="left" colspan="5" style="font-size:28px; color: #006;"><strong>ST. FRANCIS' COMPLEX SCHOOL </strong></td>
    </tr>
    <tr> 
    	<td colspan="2"><strong>P. O. BOX 136  </strong></td>
    	<td colspan="2" class="THFG" align="right">LEAD DON'T BE LED</td>
    	<td>&nbsp;</td>
    </tr>
    <tr> 
    	<td colspan="5"><strong>JASIKAN BUEM </strong></td>
        
    </tr>
    <tr> 
    	
        <td align="left" colspan="5">Tel: 0242911808, 0246504604, 0249230153</td>
       
    </tr>
    <tr> 
    	
        <td colspan="5" align="left" class="colmail">Email: jasikanstfrancis@yahoo.com</td>
    
    </tr>
    <tr> 
    	<td colspan="6"> <hr style="color:#903" /> </td>
               
    </tr>
     <tr> 
    	<td colspan="5" align="center" style="font:'Trebuchet MS', Arial, Helvetica, sans-serif; font-size:14px; font-weight:bold; text-decoration:underline"> <strong>TERMLY REPORT SHEET </strong></td>
    	<td rowspan="6" align="center" >
        <img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="110" id="pics"/>
            
          </td>
               
    </tr>
    <tr> 
    	<td colspan="5"> <br /> </td>
    </tr>
    <tr> 
    	<td><strong>Name of Pupil: </strong></td>
        <td colspan="4"><?php  echo strtoupper($row_stud['name']);?></td>
    </tr>
    <tr>
    	<td><strong>Registration No.:</strong></td>
      <td colspan="2"> <?php  echo $row_stud['regno'];?></td>
      <td colspan="2"><strong>Academic Year:</strong> <?php echo $rtyear; ?></td>
    </tr>
    <tr> 
    	<td><strong>Class: </strong></td>
        <td colspan="2"> <?php echo $row_stud['class']; ?></td>
        <td colspan="2"><span class="f">Term</span>: 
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
		 
		  ?></td>
    </tr>
    
    
     <tr> 
    	<td><strong>Next Term Begings: </strong></td>
        <td colspan="2"> <?php   
		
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
						
						?></td>
        <td colspan="2"><strong>Sex:</strong>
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
		?>
        </td>
    </tr>
     <tr> 
    	<td><strong>Position in Class : </strong></td>
        <td colspan="2">.......................................</td>
        <td colspan="2"><strong>No. On Roll:</strong>
          <?php  
			echo "  ".$row_number['id'];
		?>
        </td>
    </tr>
    <tr> 
    	<td colspan="6"> <hr style="color:#903; " /> <p> </p> </td>
        
    </tr>
    <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td> Subject</td>
        <td width="17%">Class Score (30%)</td>
        <td width="18%"> Exams Score (70%)</td>
        <td width="14%"> Total (100%)</td>
        <td width="13%" align="center">Grade </td>
        <td width="15%"> Remarks</td>
    </tr>
    <?php
		$num = 1;
	
		while($row_assess = mysql_fetch_array($qu_assess))
		{
			if($num%2 ==1)
			{
	?>
    <tr style="background-color:#DDD; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['subject_name']; ?></td>
        <td width="17%" align="center"><?php  echo $row_assess['pclass']; ?> </td>
        <td width="18%" align="center"><?php  echo $row_assess['texam']; ?></td>
        <td width="14%" align="center"> <?php  echo $row_assess['total']; ?></td>
        <td width="13%" align="center"> <?php  echo $row_assess['grade']; ?></td>
        <td width="15%"> <?php  echo $row_assess['remarks']; ?></td>
    </tr>
    <?php
			}
			if($num%2 ==0)
			{
	?>
    <tr style="background-color:#BBB; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['subject_name']; ?></td>
        <td width="17%" align="center"><?php  echo $row_assess['pclass']; ?> </td>
        <td width="18%" align="center"><?php  echo $row_assess['texam']; ?></td>
        <td width="14%" align="center"> <?php  echo $row_assess['total']; ?></td>
        <td width="13%" align="center"> <?php  echo $row_assess['grade']; ?></td>
        <td width="15%"> <?php  echo $row_assess['remarks']; ?></td>
    </tr>
    <?php
			}
			$num++;
		}
	?>
    
    <tr> 
     <td colspan="6"> <p> </p>  </td>
    </tr>
    
    <tr> 
    	<td colspan="2"><span class="bjd">Attendance:</span> ......<?php echo $row_tech_remarks['attendace_in'];  ?></td> 
        <td colspan="1"><span class="ng">Out of</span>: .. <?php echo $row_next['atten_out'];  ?>  ... </td>
        <td colspan="3"><span class="ng">Promoted To</span>: <?php echo strtoupper($row_tech_remarks['class']);  ?></td>
    </tr>
    <tr> 
    	<td colspan="6">
        <br/>
        <span class="ng">Conduct : </span>....<?php echo strtoupper($row_tech_remarks['conduct']);  ?></td> 
    </tr>
    <tr> 
    
  
    <tr> 
    	<td colspan="6"> <br />
    	  <span class="ng">Interest : </span>..........<?php echo strtoupper($row_tech_remarks['interest']);  ?></td> 
    </tr>
    <tr> 
    	<td colspan="6"><br />
    	 <span class="ng"> Class Teacher's Remarks: </span>.............<?php echo strtoupper($row_tech_remarks['remarks']);  ?></td> 
    </tr>
   
    <tr> 
    	<td colspan="6"><br />
    	 <span class="ng"> Class Teacher's Name: </span>.............<?php echo "";  ?></td> 
    </tr>
    <tr> 
    	<td colspan="6"><br />
    	  <span class="ng">Headteacher's Signature :</span><span class="font_fot"> ................................................................................................................................................................</span></td> 
    </tr>
</table>
	<br style="page-break-after:always" />
<?php
	
	}
?>

<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>