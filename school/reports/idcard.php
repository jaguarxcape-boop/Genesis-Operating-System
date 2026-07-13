<?php
include_once("../connections/connection.php");
	
	// get student details
	$qu_stud = mysql_query("SELECT regno, lname, fname, mname, t2.class, t1.academic_year,
							t1.sex, t2.class_name, t1.studid, dob,level
							from schoolinfo.student_tb  as t1
							left JOIN schoolinfo.class as t2 on t2.cid = t1.class
							left JOIN schoolinfo.level as t3 on t3.levelid = t1.levelid
							");
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>id card</title>

<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>
</head>

<body>

	<?php
	while($row_stud = mysql_fetch_array($qu_stud))
	{
	?>
<table style="border-color:#000; b border:dotted" width="367" border="1" class="ui-corner-all">
	<tr> 
    	<td width="357">
        <table width="100%" style="font-family:'Trebuchet MS', Arial, Helvetica, sans-serif;  background-image:url(../image/kp.jpg); background-repeat:repeat">
        	<tr> 
            	<td style="font-size:17px; color:#007; font-weight:bold;" colspan="2"> ST. FRANCIS' COMPLEX SCHOOL</td>
                <td width="14%" rowspan="2" style="font-size:12px" align="right">
                <img src="../image/Jasikan Logo Logo 2.JPG" height="45" width="45" />
                </td>
            </tr>
            <tr> 
             	<td style="font-size:11px" colspan="2"><strong>P. O. BOX 136, JASIKAN, V/R, GHANA</strong></td>
            </tr>
         
     <tr>  <td colspan="3"> <hr  style="size:inherit; color:#2A00AA"/></td></tr>
           	<tr> 
            	<td width="38%" rowspan="3">
                <img src="viewpics.php?id=<?php echo $row_stud['studid'];?>" alt="student picture" height="120" width="120" id="pics"/>
                </td>
               <td style="font-size:14px" colspan="2"><strong>
			   <?php echo strtoupper($row_stud['lname']). ", ". strtoupper($row_stud['fname']);
			   if($row_stud['mname']== '')
			   {
			   }
			   else
			   {
				   echo ", ". strtoupper($row_stud['mname']);
			   }
			    ?>
               </strong></td>
            </tr>
            <tr> 
            	<td colspan="2"><?php echo $row_stud['regno'];  ?></td>
            </tr>
            <tr b> 
            	<td colspan="2">
                <table width="100%" border="1" style="font-size:10px;">
            	  <tr>
            	    <td width="33%">Date of Birth</td>
            	    <td width="67%" style="font-weight:bold"><?php echo $row_stud['dob']; ?></td>
          	    </tr>
            	  <tr>
            	    <td>Level</td>
            	    <td style="font-weight:bold"><?php echo $row_stud['level']; ?></td>
          	    </tr>
            	  <tr>
            	    <td>Expiry Date</td>
            	    <td>&nbsp;</td>
          	    </tr>
          	  </table></td>
            </tr>
           </table>
        </td>
    </tr>
    <tr > 
    	<td style="background:#004; color:#EEE" align="center"> <span style="font-size:12px; font-size:16px; font-weight:bold; text-align:center" class="ui-corner-bottom">PUPIL IDENTITY CARD</span></td>
    </tr>
</table>
<?php
	}
?>
<?php
	
	mysql_close($schoolcon);
	?>	

</body>
</html>