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
	$qu_ses = mysql_query("SELECT distinct(code) as sec from schoolassess.assessment
							WHERE studid = '$st_reg' order by sec asc") or die(mysql_error());
	

		
	// get student details
	
	
	$qu_stud = mysql_query("SELECT regno, concat(lname, ' ', fname, ' ', IFNULL(mname,' '))as name, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid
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
<title>Cumlative</title>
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
    <td colspan="7">STUDENT'S CUMLATIVE RECORDS<br />
 </td>
    <td rowspan="5"><img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="110" id="pics"/></td>
  </tr>
   
  <tr>
    <td colspan="5"><strong>Name of Studen</strong>t:
    <?php  echo strtoupper($row_stud['name']); ?> </td>
    <td colspan="2"><strong>Registration No.:</strong> <?php  echo $row_stud['regno'];?></td>
  </tr>
   <tr>
    <td colspan="3"><strong>Date of Birth</strong>: </td>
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
	$code = $sess['sec'];
	
	

		
		//get assessment variables
	$qu_assess = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, max(t1.total) as total, t1.grade, t1.remarks 
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE t1.code = '$code' and regno = '$reg'")  or die(mysql_error());
		
	
		
  ?>
   <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td colspan="3">&nbsp;</td>
    <td>&nbsp;</td>
    <?php
	if($sn == 1)
		{
	?>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td rowspan="2"><strong>Subject</strong></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td><strong>Total Score</strong></td>
    <td colspan="3">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr style="background-color:#000; color:#FFF" align="center">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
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
  <?php
		}
		
		while($row_assess = mysql_fetch_array($qu_assess))
		{
			
	?>
   <tr style="background-color:#FFF; font-weight:bold; ">
    <td><?php  echo $row_assess['subject_name']; ?></td>
    <td align="center">&nbsp;</td>
    <td align="center">&nbsp;</td>
    <td align="center"><?php  echo $row_assess['total']; ?></td>
    <td colspan="3" align="center">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  
  
  <?php
			 
			}
			
		
	?>
 
   

<?php
	}
	
	
	mysql_close($schoolcon);
?>
</table>
</body>
</html>