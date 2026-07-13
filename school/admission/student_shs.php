<?php
	include_once("../connections/connection.php");	
	
	$studid = $_GET['studid'];
	
	
	$result = "SELECT studid,regno, title, lname, mname, fname, doa, dob, t1.sex, t1.class as class, t5.level,
				academic_year, guardian_name, guardian_address, phone, mobile, last_school, roomno, 
				email,home_town, daystatus, t2.nation_name, t3.hname, t4.region, t6.class as cd 
				from schoolinfo.student_tb as t1
				left JOIN schoolinfo.nation as t2 on t2.nationid = t1.nationid
				left JOIN schoolinfo.house_tb as t3 on t3.houseid = t1.houseid
				left JOIN schoolinfo.region as t4 on t4.regionid = t1.regionid
				left JOIN schoolinfo.level as t5 on t5.levelid = t1.levelid
				left JOIN schoolinfo.class as t6 on t6.cid = t1.class
				where t1.studid ='$studid'";
		$query = mysql_query($result);
		$row = mysql_fetch_array($query);
		
	$yr = date('Y');
	$pyr = $yr - 2;
	$nyr = $yr + 2;
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                   		    <tr>
                                        

                                                 
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENT'S SENIOR HIGH SCHOOL INFORMATION</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
      <form name="frm2" action="student_shsconf.php" method="post">                                                     
      <tr>
       <td class="gred">Student ID.</td> <td>
       <input type="text" name="regno" size="20" value="<?php echo $row['regno']; ?>" disabled="disabled" id="disabled"/>
       <input type="hidden" name="studid" value="<?php  echo $studid;?>" />
       
       
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="viewpics.php?id=<?php echo $row['studid'];?>" alt="student picture" 
                height="150" width="150" id="pics"/></td></tr>
          
        <tr>
      <td class="gred"> Title</td>
      	<td>
        <input type="text" name="title" size="7" value="<?php echo $row['title']; ?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>                                                   
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="50" value="<?php  echo $row['lname'];?>" disabled="disabled" id="disabled"/>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
            <input type="text" name="fname" size="50" value="<?php  echo $row['fname'];?>" disabled="disabled" id="disabled"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" value="<?php  echo $row['mname'];?>" disabled="disabled" id="disabled"/>
      </td></tr>
       
       <tr>
         <td class="gred">Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" value="<?php echo $row['dob']; ?>" disabled="disabled" id="disabled"/>
         </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         <input type="text" size="10" value="<?php echo $row['sex'];?>" disabled="disabled" id="disabled"/>
         </td></tr>
         <tr>
           <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> Senior High School Information
             <hr style="color:#2A1FFF" />
             </td>
         </tr>
      <tr>
      <td class="gred"> Senior High School</td>
      	<td colspan="2">
        <select name="shs" required= "required">
        <option  value=""> --- Select SHS ---</option>
        	
                <?php
			
					$classquery= mysql_query("SELECT schid, school, town from schoolinfo.shs_school order by school");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
          <option value="<?php  echo $classrow['schid']; ?>"> <?php  echo $classrow['school'] . " >> ". $classrow['town']; ?></option>
            <?php
			
					}
			?>
        </select>
        </td>
      </tr>  
       <tr>
      <td class="gred"> Programme</td>
      	<td colspan="2">
        <select name="prog" required= "required">
        <option  value=""> --- Select Programme ---</option>
        	
                <?php
			
					$classquery= mysql_query("SELECT progid, program from schoolinfo.shs_program order by program");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
          <option value="<?php  echo $classrow['progid']; ?>"> <?php  echo $classrow['program']; ?></option>
            <?php
			
					}
			?>
        </select>
        </td>
      </tr> 
      <tr>
      <td class="gred"> Year Group</td>
      	<td colspan="2">
        <select name="yr" required= "required">
        <option  value=""> --- Year ---</option>
        	
                <?php
			
					for($a = $pyr; $a <= $nyr; $a++)
					{
			?>
          <option value="<?php  echo $a; ?>"> <?php  echo $a; ?></option>
            <?php
			
					}
			?>
        </select>
        </td>
      </tr>
      <tr>
        <td style="color:#09C; font-weight:bold;" colspan="3" align="center"><hr style="color:#2A1FFF" />
          </td>
      </tr>
        <tr id='bgg'><td></td> <td></td> <td>
          <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
                 </form>
                                                    </table>
                                                
                                                
                                                
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
                                                
                                    
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>